import { motion } from 'framer-motion'

export default function Preloader() {
  return (
    <motion.div className="fixed inset-0 z-[90] grid place-content-center justify-items-center gap-6 bg-bg" exit={{ opacity: 0, transition: { duration: 0.35 } }}
      role="status" aria-label="Loading Mark">
      <div className="flex h-16 items-center gap-2" aria-hidden="true">
        {[0.35, 0.8, 0.5, 1, 0.6, 0.85, 0.3].map((h, i) => (
          <motion.span key={i} className="w-2 rounded-full bg-accent" style={{ height: 64 * h }}
            animate={{ scaleY: [0.25, 1, 0.25] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.08, ease: 'easeInOut' }} />
        ))}
      </div>
      <span className="text-3xl font-semibold tracking-tight">Mark</span>
    </motion.div>
  )
}
