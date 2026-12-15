import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BRAND, RULES } from '../brand'
import { CoverPicture } from '../components/Cover'
import { Header } from '../components/Chrome'
import { Check } from '../components/Motifs'
import { useLoyalty } from '../store'

export default function Join() {
  const { join } = useLoyalty()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', phone: '', birthday: '', branch: BRAND.branch, consent: true })
  const [errors, setErrors] = useState({})
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  function submit(e) {
    e.preventDefault()
    const errs = {}
    if (form.name.trim().length < 2) errs.name = 'Please enter your name.'
    if (form.phone.replace(/\D/g, '').length < 10) errs.phone = 'Enter a 10-digit mobile number.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    join({ name: form.name.trim(), phone: form.phone })
    navigate('/rewards')
  }

  return (
    <>
      <Header cta={false} />
      <main id="main" className="cover join">
        <CoverPicture priority />
        <div className="wrap">
          <form className="join-card" onSubmit={submit} noValidate aria-labelledby="join-title">
            <div style={{ display: 'grid', gap: '.6rem' }}>
              <span className="eyebrow">{BRAND.club}</span>
              <h1 id="join-title">Join, and your first {RULES.welcomeBonus} points are on us.</h1>
              <p className="lede">Your phone number is your membership card.</p>
            </div>
            <ul className="join-perks">
              <li><Check /> 1 point for every ₹{RULES.rupeesPerPoint}, dine-in or takeaway</li>
              <li><Check /> A free chicken dum biryani at 400 points</li>
              <li><Check /> A treat in your birthday month</li>
            </ul>
            <div className="field">
              <label htmlFor="name">Your name</label>
              <input id="name" className="input" autoComplete="name" value={form.name} onChange={set('name')}
                aria-invalid={!!errors.name} aria-describedby={errors.name ? 'name-err' : undefined} />
              {errors.name && <span id="name-err" className="error">{errors.name}</span>}
            </div>
            <div className="field">
              <label htmlFor="phone">Mobile number</label>
              <input id="phone" className="input" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98400 12345"
                value={form.phone} onChange={set('phone')}
                aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'phone-err' : 'phone-hint'} />
              {errors.phone ? <span id="phone-err" className="error">{errors.phone}</span>
                : <span id="phone-hint" className="hint">We only text you about your points. Never spam.</span>}
            </div>
            <div className="row-2">
              <div className="field">
                <label htmlFor="birthday">Birthday <span className="hint">(optional)</span></label>
                <input id="birthday" className="input" type="date" value={form.birthday} onChange={set('birthday')} />
              </div>
              <div className="field">
                <label htmlFor="branch">Usual branch</label>
                <select id="branch" className="select input" value={form.branch} onChange={set('branch')}>
                  <option>Anna Nagar</option><option>Velachery</option><option>T. Nagar</option><option>OMR, Thoraipakkam</option>
                </select>
              </div>
            </div>
            <label className="check">
              <input type="checkbox" checked={form.consent} onChange={set('consent')} />
              Text me when I unlock a reward or a double-points day is on.
            </label>
            <button className="btn btn-primary" type="submit">Create my membership</button>
          </form>
        </div>
      </main>
    </>
  )
}
