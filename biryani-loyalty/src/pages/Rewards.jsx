import { Link } from 'react-router-dom'
import { BRAND, OFFERS, REWARDS, TIERS, tierFor } from '../brand'
import { BannerPicture, OfferImage } from '../components/Cover'
import { Footer, Header } from '../components/Chrome'
import { Seal } from '../components/Motifs'
import { inr, useLoyalty, when } from '../store'

export default function Rewards() {
  const { member, purchases, redemptions, redeem } = useLoyalty()
  const tier = tierFor(member.lifetime)
  const next = REWARDS.find((r) => r.pts > member.points) ?? REWARDS[REWARDS.length - 1]
  const prev = [...REWARDS].reverse().find((r) => r.pts <= member.points)
  const base = prev?.pts ?? 0
  const progress = Math.min(1, (member.points - base) / Math.max(1, next.pts - base))
  const filled = member.points >= next.pts ? 20 : Math.round(progress * 20)
  const nextTier = TIERS.find((t) => t.from > member.lifetime)

  const history = [
    ...purchases.filter((p) => p.customerId === member.id).map((p) => ({ id: p.id, at: p.at, title: p.items, meta: inr(p.amount), pts: Math.floor(p.amount / 10) })),
    ...redemptions.filter((r) => r.customerId === member.id).map((r) => ({ id: r.id, at: r.at, title: `Redeemed: ${r.reward}`, meta: 'Reward', pts: -r.pts })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <>
      <Header solid />
      <main id="main" className="paper" style={{ paddingBottom: '4rem' }}>
        <section className="member-top">
          <div className="wrap">
            <span className="eyebrow on-dark">{BRAND.club}</span>
            <h1>Vanakkam, {member.name.split(' ')[0]}.</h1>
            <p>{member.points >= next.pts ? 'You can redeem your top reward today.' : `${next.pts - member.points} points to go until ${next.name.toLowerCase()}.`}</p>
          </div>
        </section>

        <div className="wrap">
          <div className="member-grid">
            <section className="label-card" aria-labelledby="points-title">
              <div className="label-card-top">
                <div>
                  <span className="eyebrow">{tier.name} member</span>
                  <p className="member-name">{member.name}</p>
                </div>
                <Seal label={`${tier.name} tier seal`} />
              </div>
              <div className="label-card-body">
                <h2 id="points-title" className="sr-only">Your points</h2>
                <p className="points-big"><strong>{member.points.toLocaleString('en-IN')}</strong><span>points to spend</span></p>
                <div className="grain-meter">
                  <div className="grain-meter-track" role="progressbar" aria-label={`Progress to ${next.name}`}
                    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                    {Array.from({ length: 20 }, (_, i) => <i key={i} className={i < filled ? 'on' : ''} />)}
                  </div>
                  <div className="grain-meter-meta">
                    <span>Next: <strong>{next.name}</strong></span>
                    <span><strong>{member.points}</strong> / {next.pts}</span>
                  </div>
                </div>
                <p style={{ color: 'var(--ink-muted)', fontSize: '.92rem' }}>
                  {member.visits} visits · {member.lifetime.toLocaleString('en-IN')} points earned all-time
                  {nextTier && <> · {nextTier.from - member.lifetime} more to <strong style={{ color: 'var(--copper-700)' }}>{nextTier.name}</strong></>}
                </p>
              </div>
            </section>

            <section className="card" aria-labelledby="redeem-title">
              <div className="card-head">
                <h2 id="redeem-title" style={{ fontSize: '1.5rem' }}>Redeem</h2>
                <span className="pill">Show this at the counter</span>
              </div>
              <ul className="ladder">
                {REWARDS.map((r) => {
                  const ok = member.points >= r.pts
                  return (
                    <li key={r.name} className={ok ? 'unlocked' : ''}>
                      <span className="ladder-pts">{r.pts}<small>points</small></span>
                      <span className="ladder-name">{r.name}</span>
                      {ok
                        ? <button className="btn btn-dark btn-sm" onClick={() => redeem(member.id, r)}>Redeem</button>
                        : <span className="pill">{r.pts - member.points} to go</span>}
                    </li>
                  )
                })}
              </ul>
            </section>
          </div>

          <div className="reward-banner" style={{ marginTop: '2.5rem' }}>
            <BannerPicture stem="reward-banner" />
            <div className="reward-banner-copy">
              <span className="eyebrow">Birthday month</span>
              <h2>Double points all month, and the raita is on us.</h2>
              <p>Add your birthday at the counter and we will remind you a week before.</p>
            </div>
          </div>

          <div className="member-grid" style={{ marginTop: '2.5rem' }}>
            <section className="card" aria-labelledby="history-title">
              <div className="card-head"><h2 id="history-title" style={{ fontSize: '1.5rem' }}>Recent activity</h2></div>
              {history.length ? (
                <ul className="history">
                  {history.slice(0, 6).map((h) => (
                    <li key={h.id}>
                      <span>{h.title}<br /><span className="meta">{when(h.at)} · {h.meta}</span></span>
                      <span className={`pts${h.pts < 0 ? ' neg' : ''}`}>{h.pts > 0 ? '+' : ''}{h.pts}</span>
                    </li>
                  ))}
                </ul>
              ) : <p style={{ color: 'var(--ink-muted)' }}>Your welcome points are in. Your first order will show up here.</p>}
            </section>
            <section aria-labelledby="member-offers-title">
              <h2 id="member-offers-title" style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Earn faster this week</h2>
              <div style={{ display: 'grid', gap: '1rem' }}>
                {OFFERS.slice(0, 2).map((o) => (
                  <article className="offer" key={o.title} style={{ flexDirection: 'row' }}>
                    <div className="offer-media" style={{ width: '38%', aspectRatio: 'auto', flex: 'none' }}><OfferImage stem={o.img} alt="" /></div>
                    <div className="offer-body"><h3 style={{ fontSize: '1.1rem' }}>{o.title}</h3><span className="offer-points">{o.points}</span></div>
                  </article>
                ))}
              </div>
              <p style={{ marginTop: '1rem' }}><Link to="/" state={{ scrollTo: 'rewards' }}>All offers and rewards</Link></p>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
