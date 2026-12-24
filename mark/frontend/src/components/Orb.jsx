import { useEffect, useRef } from 'react'
import { loudness } from '../lib/voice'

const DOTS = Array.from({ length: 900 }, (_, i) => { // points spread evenly over a sphere
  const y = 1 - (2 * (i + 0.5)) / 900
  const r = Math.sqrt(1 - y * y)
  const a = i * Math.PI * (3 - Math.sqrt(5))
  return [Math.cos(a) * r, y, Math.sin(a) * r]
})
const MOOD = { idle: [0.15, 0.03], listening: [0.3, 0.05], hearing: [0.5, 0.1], thinking: [1.5, 0.08], speaking: [0.6, 0.12] } // [spin, ripple]

/** A sphere of points that turns, ripples and swells with the sound of the conversation. */
export default function Orb({ phase = 'idle', analyser, className = '' }) {
  const canvas = useRef(null)
  const live = useRef({})
  live.current = { phase, analyser }

  useEffect(() => {
    const el = canvas.current
    const g = el.getContext('2d')
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame, turn = 0, level = 0, spin = 0.15, ripple = 0.03, last = performance.now()
    const draw = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      const size = el.clientWidth * Math.min(2, devicePixelRatio)
      if (el.width !== size) el.width = el.height = size
      const [toSpin, toRipple] = MOOD[live.current.phase]
      spin += (toSpin - spin) * 0.05
      ripple += (toRipple - ripple) * 0.05
      level += (loudness(live.current.analyser?.()) - level) * 0.25
      turn += still ? 0 : dt * spin
      const accent = getComputedStyle(el).color
      const c = size / 2
      const radius = c * (0.62 + level * 0.14)
      g.clearRect(0, 0, size, size)
      g.fillStyle = accent
      const time = still ? 0 : t / 1000
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
      for (const [x, y, z] of DOTS) {
        const px = x * cos - z * sin
        const pz = x * sin + z * cos
        const wave = 1 + (ripple + level * 0.25) * Math.sin(y * 5 + time * 2.4 + px * 3) * Math.cos(pz * 4 - time * 1.7)
        const depth = (pz + 1) / 2
        g.globalAlpha = 0.12 + depth * 0.88
        const dot = (0.0035 + depth * 0.006) * size
        g.beginPath()
        g.arc(c + px * radius * wave, c + y * radius * wave, dot / 1.6, 0, 7)
        g.fill()
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])

  return <canvas ref={canvas} className={`aspect-square text-accent ${className}`} aria-hidden="true" />
}
