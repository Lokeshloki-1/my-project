import { useEffect, useRef } from 'react'
import { bars } from '../lib/voice'

const COUNT = 41

/** Live bars of the microphone while listening, or of Mark's voice while speaking. */
export default function Waveform({ analyser, active, className = '' }) {
  const box = useRef(null)
  const source = useRef(analyser)
  source.current = analyser
  useEffect(() => {
    let frame
    const half = Math.ceil(COUNT / 2)
    const draw = () => {
      const levels = bars(active ? source.current() : null, half)
      ;[...box.current.children].forEach((bar, i) => {
        const v = levels[Math.abs(i - half + 1)] // mirrored, loudest in the middle
        bar.style.transform = `scaleY(${Math.max(0.06, v)})`
        bar.style.opacity = 0.35 + v * 0.65
      })
      if (active) frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [active])
  return (
    <div ref={box} className={`flex h-14 items-center justify-center gap-1 ${className}`} aria-hidden="true">
      {Array.from({ length: COUNT }, (_, i) => <span key={i} className="h-full w-1 rounded-full bg-accent" />)}
    </div>
  )
}
