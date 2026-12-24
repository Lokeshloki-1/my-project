import { motion, useMotionValue, useSpring } from 'framer-motion'
import { useEffect, useState } from 'react'

const FINE = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'

export default function Cursor() {
  const [shown, setShown] = useState(false)
  const [over, setOver] = useState('') // '' | 'action' | 'text'
  const x = useMotionValue(-100)
  const y = useMotionValue(-100)
  const ringX = useSpring(x, { stiffness: 600, damping: 38 })
  const ringY = useSpring(y, { stiffness: 600, damping: 38 })

  useEffect(() => {
    if (!matchMedia(FINE).matches) return undefined
    const move = (e) => {
      if (e.pointerType !== 'mouse') return
      x.set(e.clientX)
      y.set(e.clientY)
      setShown(true)
      document.documentElement.classList.add('custom-cursor')
      const target = e.target.closest?.('input:not([type=checkbox]),textarea,button,a,select,label,summary')
      setOver(!target ? '' : target.matches('input,textarea') ? 'text' : 'action')
    }
    const leave = () => setShown(false)
    addEventListener('pointermove', move)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
      document.documentElement.classList.remove('custom-cursor')
    }
  }, [x, y])

  if (!shown || over === 'text') return null
  return (
    <div className="pointer-events-none fixed inset-0 z-[100]" aria-hidden="true">
      {!over && <motion.span className="absolute -ml-1 -mt-1 size-2 rounded-full bg-accent" style={{ x, y }} />}
      <motion.span className={`absolute -ml-4 -mt-4 size-8 rounded-full border ${over ? 'border-text' : 'border-accent'}`} style={{ x: ringX, y: ringY }}
        animate={{ scale: over ? 1.4 : 1, opacity: over ? 1 : 0.5 }} />
    </div>
  )
}
