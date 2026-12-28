import { useCallback, useEffect, useRef, useState } from 'react'
import SareeRack from './SareeRack.jsx'
import { shrink, snap } from './photo.js'
import { useCamera } from './useCamera.js'

const COUNTDOWN = 3
const KIOSK = new URLSearchParams(location.search).has('kiosk')
const KIOSK_IDLE_MS = 120_000

async function requestLook(photo, saree, signal) {
  const body = new FormData()
  body.append('photo', photo, 'photo.jpg')
  body.append('saree', saree.id)
  body.append('consent', 'yes')
  const r = await fetch('/api/tryon', { method: 'POST', body, signal })
  if (r.ok) return r.blob()
  const problem = await r.json().catch(() => null)
  throw Object.assign(new Error(problem?.message ?? 'Something went wrong. Please try again.'), { friendly: true })
}

export default function App() {
  const [shop, setShop] = useState(null) // { sarees, ai_connected, ai_name }
  const [loadFailed, setLoadFailed] = useState(false)
  const [started, setStarted] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [saree, setSaree] = useState(null)
  const [photo, setPhoto] = useState(null) // { blob, url } the customer's still picture
  const [looks, setLooks] = useState({}) // saree id -> { blob, url }
  const [count, setCount] = useState(0)
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState(null)

  const videoRef = useRef(null)
  const fileRef = useRef(null)
  const urls = useRef([]) // every object URL made for this customer, so all can be released
  const run = useRef(null) // AbortController of the current countdown or AI request
  const camera = useCamera(videoRef)

  const loadShop = useCallback(() => {
    fetch('/api/sarees')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
      .then((data) => { setShop(data); setLoadFailed(false) })
      .catch(() => setLoadFailed(true))
  }, [])
  useEffect(loadShop, [loadShop])

  const keep = (blob) => {
    const url = URL.createObjectURL(blob)
    urls.current.push(url)
    return { blob, url }
  }

  /** Forget this customer's pictures. They only ever existed in this browser tab. */
  const forget = useCallback(() => {
    run.current?.abort()
    urls.current.forEach((u) => URL.revokeObjectURL(u))
    urls.current = []
    setPhoto(null)
    setLooks({})
    setSaree(null)
    setMessage(null)
    setCount(0)
    setWorking(false)
  }, [])

  const { stop: stopCamera } = camera
  const finish = useCallback(() => {
    forget()
    stopCamera()
    setStarted(false)
    setAgreed(false)
  }, [forget, stopCamera])

  // On a showroom screen, the next customer must not find the last customer's pictures.
  useEffect(() => {
    if (!KIOSK || !started) return
    let timer
    const reset = () => { clearTimeout(timer); timer = setTimeout(finish, KIOSK_IDLE_MS) }
    reset()
    window.addEventListener('pointerdown', reset)
    return () => { clearTimeout(timer); window.removeEventListener('pointerdown', reset) }
  }, [started, finish, working])

  async function tryOn(chosen, still) {
    const abort = new AbortController()
    run.current = abort
    setMessage(null)
    setWorking(true)
    try {
      const look = await requestLook(still.blob, chosen, abort.signal)
      if (!abort.signal.aborted) setLooks((old) => ({ ...old, [chosen.id]: keep(look) }))
    } catch (e) {
      if (abort.signal.aborted) return
      setMessage(e.friendly ? e.message : 'We could not reach the server. Check the internet connection and try again.')
    } finally {
      if (run.current === abort) setWorking(false)
    }
  }

  async function pick(chosen) {
    if (count || working) return
    setSaree(chosen)
    setMessage(null)
    if (!shop.ai_connected) return // the notice explains it; we never show a made-up picture
    if (looks[chosen.id]) return
    if (photo) return tryOn(chosen, photo)
    if (!camera.ready) {
      setMessage(started ? 'Start the camera or choose a photo first.' : 'First allow the camera, then tap a saree.')
      return
    }
    const abort = new AbortController()
    run.current = abort
    for (let n = COUNTDOWN; n > 0; n--) {
      setCount(n)
      await new Promise((r) => setTimeout(r, 1000))
      if (abort.signal.aborted) return
    }
    setCount(0)
    try {
      const still = keep(await snap(videoRef.current))
      setPhoto(still)
      await tryOn(chosen, still)
    } catch {
      setMessage('The photo did not work. Please tap the saree again.')
    }
  }

  async function choosePhoto(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const blob = await shrink(file)
      forget()
      setStarted(true)
      setPhoto(keep(blob))
    } catch {
      setMessage('We could not open this photo. Please choose a JPG or PNG picture.')
    }
  }

  function begin() {
    setStarted(true)
    setMessage(null)
    camera.start('user')
    if (KIOSK) document.documentElement.requestFullscreen?.().catch(() => {})
  }

  function newPhoto() {
    forget()
    if (!camera.ready) camera.start(camera.facing)
  }

  function save() {
    const a = document.createElement('a')
    a.href = looks[saree.id].url
    a.download = `${saree.name.replace(/\s+/g, '-')}.jpg`
    a.click()
  }

  async function share() {
    const file = new File([looks[saree.id].blob], 'my-saree-look.jpg', { type: 'image/jpeg' })
    try {
      await navigator.share({ files: [file], text: `How does this saree look on me? ${saree.name}` })
    } catch (e) {
      if (e.name !== 'AbortError') setMessage('Sharing did not work. Save the photo and send it from your gallery.')
    }
  }

  const look = saree && looks[saree.id]
  const canShare = look && navigator.canShare?.({ files: [new File([look.blob], 'a.jpg', { type: 'image/jpeg' })] })
  const notice = message ?? (started && !photo ? camera.error : null)
  const notConnected = shop && !shop.ai_connected

  return (
    <main className="grid h-dvh grid-rows-[minmax(0,1fr)_auto] landscape:grid-cols-[minmax(0,1fr)_minmax(19rem,42vw)] landscape:grid-rows-1">
      <section aria-label="Mirror" className="relative min-h-0 overflow-hidden bg-maroon-deep">
        <video ref={videoRef} playsInline muted
          className={`absolute inset-0 size-full object-cover ${camera.facing === 'user' ? '-scale-x-100' : ''} ${camera.ready && !photo ? '' : 'invisible'}`} />
        {photo && <img src={look ? look.url : photo.url} alt={look ? `You wearing ${saree.name}` : 'Your photo'}
          className="absolute inset-0 size-full object-contain" />}

        {!started && (
          <div className="absolute inset-0 flex flex-col justify-end">
            {shop?.sarees[0] && <img src={shop.sarees[0].image} alt="" className="absolute inset-0 size-full object-cover" />}
            <div className="relative max-h-full overflow-y-auto">
              <div className="glass m-4 max-w-xl rounded-2xl p-5 sm:m-8 sm:p-8">
                <h1 className="font-display text-4xl leading-[1.05] text-balance sm:text-6xl">Experience your dream saree</h1>
                <p className="mt-3 text-lg text-beige sm:text-xl">Stand in front of the camera. Tap a saree. See it on you.</p>
                <label className="mt-5 flex cursor-pointer gap-3 text-base leading-snug">
                  <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)}
                    className="mt-0.5 size-7 shrink-0 accent-gold" />
                  <span>
                    I am 18 or older, and I agree that my photo is sent to {shop?.ai_name ?? 'an AI service'} to make the
                    picture. This website does not save it.
                  </span>
                </label>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button className="btn btn-gold" disabled={!agreed} onClick={begin}>Start camera</button>
                  <button className="btn btn-glass" disabled={!agreed} onClick={() => fileRef.current.click()}>Choose a photo</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {count > 0 && (
          <div role="status" className="absolute inset-0 grid place-items-center">
            <div className="text-center drop-shadow-[0_2px_12px_rgb(0_0_0/.7)]">
              <span key={count} className="block animate-count font-display text-[10rem] leading-none">{count}</span>
              <span className="text-2xl font-semibold">Stand straight and look at the camera</span>
            </div>
          </div>
        )}

        {working && (
          <div role="status" className="absolute inset-0 grid place-items-end overflow-hidden">
            <div className="absolute inset-0 animate-silk bg-cover opacity-60 [mask-image:linear-gradient(90deg,transparent,#000_40%,#000_60%,transparent)]"
              style={{ backgroundImage: `url("${saree.image}")` }} />
            <p className="glass relative m-4 justify-self-center rounded-xl px-6 py-4 text-center text-xl font-semibold">
              Draping {saree.name} on you. This can take up to a minute.
            </p>
          </div>
        )}

        {started && !count && !working && (
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 p-4">
            {notConnected && (
              <p role="status" className="glass max-w-xl rounded-xl px-5 py-3 text-center text-lg">
                The AI try-on is not connected yet, so we can’t show {saree ? saree.name : 'sarees'} on you. Add an AI key to
                switch it on.
              </p>
            )}
            {notice && <p role="alert" className="glass max-w-xl rounded-xl px-5 py-3 text-center text-lg">{notice}</p>}
            {!notice && !notConnected && !look && (camera.ready || photo) && (
              <p className="glass rounded-xl px-5 py-3 text-center text-xl font-semibold">
                {photo ? 'Tap a saree to see it on you' : 'Show your full body, then tap a saree'}
              </p>
            )}
            {look && <p className="glass rounded-xl px-4 py-2 text-center">{saree.name}. AI picture; the real saree can look a little different.</p>}
            <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
              {look && canShare && <button className="btn btn-gold" onClick={share}>Share</button>}
              {look && <button className={`btn ${canShare ? 'btn-glass' : 'btn-gold'}`} onClick={save}>Save photo</button>}
              {message && saree && photo && !look && shop.ai_connected &&
                <button className="btn btn-gold" onClick={() => tryOn(saree, photo)}>Try again</button>}
              {photo && <button className="btn btn-glass" onClick={newPhoto}>New photo</button>}
              {!photo && camera.error && <button className="btn btn-gold" onClick={() => camera.start('user')}>Start camera</button>}
              {!photo && camera.error && <button className="btn btn-glass" onClick={() => fileRef.current.click()}>Choose a photo</button>}
              {!photo && camera.ready && camera.canSwitch &&
                <button className="btn btn-glass" onClick={() => camera.start(camera.facing === 'user' ? 'environment' : 'user')}>Switch camera</button>}
              <button className="btn btn-glass" onClick={finish}>Finish</button>
            </div>
          </div>
        )}
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={choosePhoto} />
      </section>

      <div className="flex min-h-0 min-w-0 flex-col bg-ivory">
        <div aria-hidden="true" className="temple shrink-0 bg-maroon" />
        {shop ? <SareeRack sarees={shop.sarees} selected={saree?.id} tried={Object.keys(looks)} busy={working || count > 0} onPick={pick} />
          : <div className="grid min-h-48 place-items-center p-6 text-center text-lg text-maroon-deep">
              {loadFailed ? <div><p className="mb-3">The sarees did not load.</p><button className="btn btn-gold" onClick={loadShop}>Load again</button></div> : 'Loading sarees…'}
            </div>}
      </div>
    </main>
  )
}
