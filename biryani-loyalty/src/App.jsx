import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import Landing from './pages/Landing'
import Join from './pages/Join'
import Rewards from './pages/Rewards'
import Owner from './pages/Owner'

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/join" element={<Join />} />
        <Route path="/rewards" element={<Rewards />} />
        <Route path="/owner" element={<Owner />} />
        <Route path="*" element={<Landing />} />
      </Routes>
    </>
  )
}
