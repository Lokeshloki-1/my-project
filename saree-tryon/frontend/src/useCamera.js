import { useCallback, useEffect, useRef, useState } from 'react'

const PROBLEMS = {
  NotAllowedError: 'The camera is blocked. Allow the camera for this website in your browser settings, or choose a photo instead.',
  NotFoundError: 'No camera was found. Connect one, or choose a photo instead.',
  NotReadableError: 'Another app is using the camera. Close it and try again, or choose a photo instead.',
}

export function useCamera(videoRef) {
  const streamRef = useRef(null)
  const wanted = useRef(0) // the newest start/stop call wins
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(null)
  const [facing, setFacing] = useState('user')
  const [canSwitch, setCanSwitch] = useState(false)

  const stop = useCallback(() => {
    wanted.current++
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setReady(false)
  }, [])

  const start = useCallback(async (side) => {
    stop()
    const mine = wanted.current
    setError(null)
    setFacing(side)
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('The camera only works on a secure (https) website. You can choose a photo instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: side, width: { ideal: 1920 }, height: { ideal: 1080 } },
      })
      if (mine !== wanted.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      streamRef.current = stream
      stream.getVideoTracks()[0].onended = () => {
        setReady(false)
        setError('The camera was disconnected. Connect it and start again, or choose a photo instead.')
      }
      videoRef.current.srcObject = stream
      await videoRef.current.play()
      const devices = await navigator.mediaDevices.enumerateDevices()
      if (mine !== wanted.current) return
      setCanSwitch(devices.filter((d) => d.kind === 'videoinput').length > 1)
      setReady(true)
    } catch (e) {
      if (mine === wanted.current) setError(PROBLEMS[e.name] ?? 'The camera did not start. Try again, or choose a photo instead.')
    }
  }, [stop, videoRef])

  useEffect(() => stop, [stop])
  return { ready, error, facing, canSwitch, start, stop }
}
