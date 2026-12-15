import { useMemo, useState } from 'react'
import { BRAND, pointsFor, tierFor } from '../brand'
import { BannerPicture } from '../components/Cover'
import { Header } from '../components/Chrome'
import { inr, maskPhone, useLoyalty, when } from '../store'

const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString()
const tierPill = { Grain: 'pill', Saffron: 'pill pill-saffron', 'Copper Handi': 'pill pill-copper' }

export default function Owner() {
  const { customers, purchases, redemptions, byId, findByPhone, recordPurchase } = useLoyalty()
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [items, setItems] = useState('')
  const [notice, setNotice] = useState('')
  const [q, setQ] = useState('')

  const found = phone.replace(/\D/g, '').length >= 10 ? findByPhone(phone) : null
  const pts = pointsFor(amount)

  const stats = useMemo(() => {
    const todays = purchases.filter((p) => isToday(p.at))
    return {
      members: customers.length,
      visits: todays.length,
      sales: todays.reduce((s, p) => s + p.amount, 0),
      issued: todays.reduce((s, p) => s + pointsFor(p.amount), 0),
      redeemed: redemptions.length,
    }
  }, [customers, purchases, redemptions])

  const list = customers
    .filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()) || c.phone.includes(q.replace(/\D/g, '')))
    .sort((a, b) => b.last.localeCompare(a.last))

  function submit(e) {
    e.preventDefault()
    if (!found || !(Number(amount) > 0)) return
    const added = recordPurchase({ customerId: found.id, amount, items })
    setNotice(`${added} points added for ${found.name}.`)
    setAmount(''); setItems(''); setPhone('')
  }

  return (
    <div className="owner-page">
      <Header solid cta={false} />
      <section className="owner-banner" aria-labelledby="owner-title">
        <BannerPicture stem="owner-banner" />
        <div className="wrap">
          <div>
            <span className="eyebrow on-dark">Owner dashboard</span>
            <h1 id="owner-title">{BRAND.branch} branch, today</h1>
            <p>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          </div>
        </div>
      </section>

      <main id="main" className="wrap">
        <section className="kpis" aria-label="Today at a glance">
          <div className="kpi"><span className="kpi-label">Members</span><span className="kpi-value">{stats.members}</span><span className="kpi-note">all branches</span></div>
          <div className="kpi"><span className="kpi-label">Member visits today</span><span className="kpi-value">{stats.visits}</span><span className="kpi-note">{inr(stats.sales)} in sales</span></div>
          <div className="kpi"><span className="kpi-label">Points issued today</span><span className="kpi-value">{stats.issued}</span><span className="kpi-note">1 per ₹10</span></div>
          <div className="kpi"><span className="kpi-label">Rewards redeemed</span><span className="kpi-value">{stats.redeemed}</span><span className="kpi-note">this week</span></div>
        </section>

        <div className="owner-grid">
          <div>
            <section className="panel" aria-labelledby="record-title">
              <div className="panel-head"><h2 id="record-title">Record a purchase</h2></div>
              <form className="form-stack" onSubmit={submit}>
                <div className="field">
                  <label htmlFor="o-phone">Customer mobile</label>
                  <input id="o-phone" className="input" type="tel" inputMode="numeric" value={phone}
                    onChange={(e) => { setPhone(e.target.value); setNotice('') }} placeholder="10-digit number" aria-describedby="o-phone-status" />
                  <span id="o-phone-status" className="hint" aria-live="polite">
                    {found ? <>Found <strong>{found.name}</strong> · {found.points} points</> : phone.replace(/\D/g, '').length >= 10 ? 'No member with this number. Ask them to join.' : 'Try 9840012345'}
                  </span>
                </div>
                <div className="field">
                  <label htmlFor="o-amount">Bill amount (₹)</label>
                  <input id="o-amount" className="input" type="number" min="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="o-items">Items <span className="hint">(optional)</span></label>
                  <input id="o-items" className="input" value={items} onChange={(e) => setItems(e.target.value)} placeholder="e.g. Mutton biryani ×2" />
                </div>
                {pts > 0 && <p className="preview">This bill earns <strong>{pts} points</strong>.</p>}
                <button className="btn btn-dark" type="submit" disabled={!found || !(Number(amount) > 0)}>Add points</button>
                {notice && <p className="notice" role="status">{notice}</p>}
              </form>
            </section>

            <section className="panel" aria-labelledby="recent-title">
              <div className="panel-head"><h2 id="recent-title">Recent purchases</h2></div>
              <ul className="history">
                {purchases.slice(0, 5).map((p) => (
                  <li key={p.id}>
                    <span><strong>{byId(p.customerId)?.name}</strong><br /><span className="meta">{p.items} · {when(p.at)}</span></span>
                    <span style={{ textAlign: 'right' }}>{inr(p.amount)}<br /><span className="pts">+{pointsFor(p.amount)}</span></span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div>
            <section className="panel" aria-labelledby="cust-title">
              <div className="panel-head">
                <h2 id="cust-title">Customers</h2>
                <label className="sr-only" htmlFor="cust-search">Search customers</label>
                <input id="cust-search" className="input search" type="search" placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Customer</th><th>Tier</th><th className="num">Visits</th><th className="num">Points</th><th>Last visit</th></tr>
                  </thead>
                  <tbody>
                    {list.map((c) => {
                      const t = tierFor(c.lifetime)
                      return (
                        <tr key={c.id}>
                          <td className="who">{c.name}<small>{maskPhone(c.phone)}</small></td>
                          <td><span className={tierPill[t.name]}>{t.name}</span></td>
                          <td className="num">{c.visits}</td>
                          <td className="num"><strong>{c.points}</strong></td>
                          <td>{when(c.last)}</td>
                        </tr>
                      )
                    })}
                    {!list.length && <tr><td colSpan="5" style={{ color: 'var(--ink-muted)' }}>No customers match “{q}”.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="panel" aria-labelledby="red-title">
              <div className="panel-head"><h2 id="red-title">Rewards redeemed</h2></div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Customer</th><th>Reward</th><th className="num">Points</th><th>When</th></tr></thead>
                  <tbody>
                    {redemptions.map((r) => (
                      <tr key={r.id}><td className="who">{byId(r.customerId)?.name}</td><td>{r.reward}</td><td className="num">−{r.pts}</td><td>{when(r.at)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  )
}
