import { createContext, useContext, useMemo, useState } from 'react'
import { RULES, pointsFor } from './brand'

// Demo data so every screen has something real-looking to show.
// Swap this provider for API calls when the backend exists.
const today = new Date()
const ago = (mins) => new Date(today.getTime() - mins * 60000).toISOString()

const SEED_CUSTOMERS = [
  { id: 1, name: 'Priya Raman', phone: '9840012345', points: 340, lifetime: 1860, visits: 21, last: ago(55) },
  { id: 2, name: 'Arjun Krishnan', phone: '9790054321', points: 85, lifetime: 410, visits: 6, last: ago(140) },
  { id: 3, name: 'Fathima Begum', phone: '9884567012', points: 920, lifetime: 3240, visits: 38, last: ago(60 * 26) },
  { id: 4, name: 'Karthik S', phone: '9003345678', points: 205, lifetime: 705, visits: 11, last: ago(60 * 50) },
  { id: 5, name: 'Meena Iyer', phone: '9445098765', points: 40, lifetime: 40, visits: 1, last: ago(60 * 74) },
]

const SEED_PURCHASES = [
  { id: 101, customerId: 1, amount: 580, items: 'Chicken dum biryani ×2', at: ago(55) },
  { id: 102, customerId: 2, amount: 340, items: 'Veg biryani, Chicken 65', at: ago(140) },
  { id: 103, customerId: 3, amount: 1450, items: 'Family handi (mutton)', at: ago(60 * 26) },
  { id: 104, customerId: 4, amount: 420, items: 'Egg biryani, Double ka meetha', at: ago(60 * 50) },
]

const SEED_REDEMPTIONS = [
  { id: 201, customerId: 3, reward: 'Chicken dum biryani', pts: 400, at: ago(60 * 26) },
]

const Ctx = createContext(null)

export function LoyaltyProvider({ children }) {
  const [customers, setCustomers] = useState(SEED_CUSTOMERS)
  const [purchases, setPurchases] = useState(SEED_PURCHASES)
  const [redemptions, setRedemptions] = useState(SEED_REDEMPTIONS)
  const [memberId, setMemberId] = useState(1)

  const api = useMemo(() => {
    const byId = (id) => customers.find((c) => c.id === id)
    return {
      customers, purchases, redemptions,
      member: byId(memberId),
      byId,
      findByPhone: (phone) => customers.find((c) => c.phone === phone.replace(/\D/g, '').slice(-10)),
      join({ name, phone }) {
        const clean = phone.replace(/\D/g, '').slice(-10)
        const existing = customers.find((c) => c.phone === clean)
        if (existing) { setMemberId(existing.id); return existing }
        const c = { id: Date.now(), name, phone: clean, points: RULES.welcomeBonus, lifetime: RULES.welcomeBonus, visits: 0, last: new Date().toISOString() }
        setCustomers((cs) => [c, ...cs])
        setMemberId(c.id)
        return c
      },
      recordPurchase({ customerId, amount, items }) {
        const pts = pointsFor(amount)
        const at = new Date().toISOString()
        setPurchases((ps) => [{ id: Date.now(), customerId, amount: Number(amount), items: items || 'Walk-in order', at }, ...ps])
        setCustomers((cs) => cs.map((c) => c.id === customerId ? { ...c, points: c.points + pts, lifetime: c.lifetime + pts, visits: c.visits + 1, last: at } : c))
        return pts
      },
      redeem(customerId, reward) {
        setRedemptions((rs) => [{ id: Date.now(), customerId, reward: reward.name, pts: reward.pts, at: new Date().toISOString() }, ...rs])
        setCustomers((cs) => cs.map((c) => c.id === customerId ? { ...c, points: c.points - reward.pts } : c))
      },
    }
  }, [customers, purchases, redemptions, memberId])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

export const useLoyalty = () => useContext(Ctx)

export const inr = (n) => '₹' + Number(n).toLocaleString('en-IN')
export const maskPhone = (p) => `${p.slice(0, 2)}••• ••${p.slice(-3)}`
export function when(iso) {
  const d = new Date(iso), mins = Math.round((Date.now() - d) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}
