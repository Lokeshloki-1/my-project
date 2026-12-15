import { Link, NavLink } from 'react-router-dom'
import { BRAND } from '../brand'
import { Logo } from './Motifs'

export function Header({ solid = false, cta = true }) {
  return (
    <header className={`site-header${solid ? ' solid' : ''}`}>
      <div className="wrap">
        <Link to="/" className="brand" aria-label={`${BRAND.name}, ${BRAND.club} home`}>
          <Logo />
          <span className="brand-name">{BRAND.name}<small>{BRAND.club}</small></span>
        </Link>
        <nav className="nav" aria-label="Main">
          <NavLink to="/rewards" className="nav-hide">My rewards</NavLink>
          <NavLink to="/owner" className="nav-hide">For owners</NavLink>
          {cta && <Link to="/join" className="btn btn-primary btn-sm">Join free</Link>}
        </nav>
      </div>
    </header>
  )
}

export function Footer() {
  return (
    <>
      <div className="leaf-band" aria-hidden="true" />
      <footer className="site-footer">
        <div className="wrap">
          <div>
            <p className="brand-name" style={{ color: 'var(--on-dark)' }}>{BRAND.name}</p>
            <p style={{ marginTop: '.5rem', maxWidth: '26rem' }}>
              Dum biryani sealed and slow-cooked in copper handis, served on banana leaf.
              {' '}{BRAND.club} points never expire while you visit once a year.
            </p>
          </div>
          <nav aria-label="Footer" style={{ display: 'grid', gap: '.4rem' }}>
            <Link to="/join">Join {BRAND.club}</Link>
            <Link to="/rewards">My rewards</Link>
            <Link to="/owner">Owner dashboard</Link>
          </nav>
        </div>
      </footer>
    </>
  )
}
