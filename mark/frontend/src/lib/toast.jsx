import { AnimatePresence, motion } from 'framer-motion'
import { createContext, useCallback, useContext, useState } from 'react'

const Toast = createContext(() => {})
/** toast('Saved') or toast('It failed', 'error') */
export const useToast = () => useContext(Toast)

let next = 0
export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const drop = (id) => setItems((all) => all.filter((t) => t.id !== id))
  const toast = useCallback((text, kind = 'info') => {
    const id = ++next
    setItems((all) => [...all.slice(-3), { id, text, kind }])
    setTimeout(() => drop(id), kind === 'reminder' ? 60000 : 6000)
  }, [])
  return (
    <Toast value={toast}>
      {children}
      <div className="fixed right-4 top-4 z-[70] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" role="status" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.button key={t.id} layout initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }}
              onClick={() => drop(t.id)}
              className={`solid rounded-2xl border px-4 py-3 text-left text-sm whitespace-pre-line ${t.kind === 'error' ? 'border-danger text-danger' : 'border-accent'}`}>
              {t.kind === 'reminder' && <strong className="block text-accent">Reminder</strong>}
              {t.text}
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </Toast>
  )
}
