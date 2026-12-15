import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BRAND, OFFERS, REWARDS, RULES } from '../brand'
import { BannerPicture, CoverPicture, OfferImage } from '../components/Cover'
import { Footer, Header } from '../components/Chrome'
import { Cardamom, Grain, GrainRule, Handi, StarAnise } from '../components/Motifs'

const toRewards = () => document.getElementById('rewards')?.scrollIntoView({ behavior: 'smooth' })

export default function Landing() {
  const { state } = useLocation()
  // other pages link here with state.scrollTo = 'rewards'; wait for the route change's scroll-to-top first
  useEffect(() => {
    if (state?.scrollTo !== 'rewards') return
    const t = setTimeout(() => document.getElementById('rewards')?.scrollIntoView(), 0)
    return () => clearTimeout(t)
  }, [state])
  return (
    <>
      <Header />
      <main id="main">
        <section className="cover hero" aria-labelledby="hero-title">
          <CoverPicture priority />
          <div className="wrap">
            <div className="hero-copy">
              <span className="eyebrow"><Grain /> {BRAND.club} · {BRAND.name}</span>
              <h1 id="hero-title">Every handi brings you closer to <em>the next one.</em></h1>
              <p className="hero-lede">
                Earn points on every dum biryani, starter and parcel. Spend them on dessert,
                a free biryani or a family handi for Sunday lunch.
              </p>
              <div className="hero-actions">
                <Link to="/join" className="btn btn-primary">Join the Dum Club</Link>
                <button type="button" onClick={toRewards} className="btn btn-ghost">See the rewards</button>
              </div>
              <ul className="hero-facts">
                <li><strong>1 point</strong> per ₹{RULES.rupeesPerPoint}</li>
                <li><strong>{RULES.welcomeBonus} points</strong> when you join</li>
                <li><strong>Free biryani</strong> at 400</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="section paper" aria-labelledby="how-title">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">How it works</span>
              <h2 id="how-title">Three steps, no app to download.</h2>
              <p>Your phone number is your card. Tell us at the counter, or when you order a parcel.</p>
            </div>
            <ol className="steps">
              <li className="step">
                <Handi className="step-icon" />
                <span className="step-num">01</span>
                <h3>Join with your phone</h3>
                <p>Takes thirty seconds. We add {RULES.welcomeBonus} welcome points straight away.</p>
              </li>
              <li className="step">
                <StarAnise className="step-icon" />
                <span className="step-num">02</span>
                <h3>Eat, and earn</h3>
                <p>Every ₹{RULES.rupeesPerPoint} you spend, dine-in or takeaway, adds a point.</p>
              </li>
              <li className="step">
                <Cardamom className="step-icon" />
                <span className="step-num">03</span>
                <h3>Redeem at the counter</h3>
                <p>Pick a reward when you have the points. No codes, no coupons to lose.</p>
              </li>
            </ol>
          </div>
        </section>

        <section className="section dark" aria-labelledby="offers-title">
          <div className="wrap">
            <div className="section-head on-dark">
              <span className="eyebrow">This month</span>
              <h2 id="offers-title">Ways to earn faster</h2>
              <p>Offers run every week at every branch. Points land on your number as soon as the bill is paid.</p>
            </div>
            <div className="offers">
              {OFFERS.map((o) => (
                <article className="offer" key={o.title}>
                  <div className="offer-media">
                    <OfferImage stem={o.img} alt="" />
                    <span className="offer-tag">{o.tag}</span>
                  </div>
                  <div className="offer-body">
                    <h3>{o.title}</h3>
                    <p>{o.text}</p>
                    <span className="offer-points">{o.points}</span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="rewards" className="section paper" aria-labelledby="rewards-title">
          <div className="wrap" style={{ display: 'grid', gap: '2.5rem' }}>
            <div className="reward-banner">
              <BannerPicture stem="reward-banner" />
              <div className="reward-banner-copy">
                <span className="eyebrow">Most popular reward</span>
                <h2 id="rewards-title">At 400 points, the biryani is on us.</h2>
                <p>A full chicken dum biryani with raita and salan. Most members get there in about six visits.</p>
                <div><Link to="/join" className="btn btn-primary">Start earning</Link></div>
              </div>
            </div>
            <GrainRule />
            <div>
              <div className="section-head">
                <h2>Everything you can redeem</h2>
              </div>
              <ul className="ladder">
                {REWARDS.map((r) => (
                  <li key={r.name}>
                    <span className="ladder-pts">{r.pts}<small>points</small></span>
                    <span><span className="ladder-name">{r.name}</span><br /><span className="ladder-desc">{r.desc}</span></span>
                    <span className="pill pill-saffron">Any branch</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
