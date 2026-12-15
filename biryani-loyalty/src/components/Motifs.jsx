// Small original line motifs: rice grain, star anise, cardamom, handi, banana leaf.
export function Logo({ className = 'brand-mark' }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="31" fill="#e8a33d" />
      <path d="M13 31h38c0 11.5-8.5 20-19 20s-19-8.5-19-20Z" fill="#15110e" />
      <rect x="10" y="27.5" width="44" height="5" rx="2.5" fill="#8a4a24" />
      <path d="M21 27.5c2-7.5 6.3-11.5 11-11.5s9 4 11 11.5" fill="#fcf8f0" />
      <path d="M31 16.5c.6-4.6 4-7.3 8.7-7.3-.7 4.5-4 7.3-8.7 7.3Z" fill="#2f5a35" />
      <g fill="#e8a33d" opacity=".9">
        <ellipse cx="26" cy="22.5" rx="2.6" ry=".9" transform="rotate(-25 26 22.5)" />
        <ellipse cx="33" cy="20.5" rx="2.6" ry=".9" transform="rotate(15 33 20.5)" />
        <ellipse cx="38" cy="24" rx="2.6" ry=".9" transform="rotate(-10 38 24)" />
      </g>
    </svg>
  )
}

export function Grain({ size = 14, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <ellipse cx="8" cy="8" rx="6.5" ry="2.4" transform="rotate(-30 8 8)" fill="currentColor" />
    </svg>
  )
}

export function GrainRule() {
  return <div className="grain-rule" aria-hidden="true"><Grain /><Grain size={10} /><Grain /></div>
}

export function StarAnise({ className }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d="M24 24c2.5-3 6-4.5 15-3.8-5 6.3-11.6 6.4-15 3.8Z" transform={`rotate(${i * 45} 24 24)`} strokeLinejoin="round" />
      ))}
      <circle cx="24" cy="24" r="2.4" fill="currentColor" />
    </svg>
  )
}

export function Cardamom({ className }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M8 30c4-12 18-19 32-16-3 13-18 21-32 16Z" strokeLinejoin="round" />
      <path d="M11 29c8-3 17-8 26-13M15 25c2 2 5 3 8 3M21 21c2 2 5 3 8 2" strokeLinecap="round" />
      <path d="M40 14l3-3" strokeLinecap="round" />
    </svg>
  )
}

export function Handi({ className }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M9 22h30c0 9.5-6.7 16-15 16S9 31.5 9 22Z" strokeLinejoin="round" />
      <path d="M7 22h34" strokeLinecap="round" />
      <path d="M17 22c1.5-5 4-8 7-8s5.5 3 7 8" />
      <path d="M20 10c0-2 1.5-3 1.5-5M26 10c0-2 1.5-3 1.5-5" strokeLinecap="round" />
    </svg>
  )
}

export function Leaf({ className }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M6 38C10 18 24 8 42 8c-2 18-14 30-36 30Z" strokeLinejoin="round" />
      <path d="M6 38 36 14M14 30l-1-7M20 25l-1-8M26 20l-1-7M17 33l8 0M23 28l8-1M29 23l7-1" strokeLinecap="round" />
    </svg>
  )
}

// Scalloped seal like the stamp on a takeaway parcel.
export function Seal({ label, className = 'seal' }) {
  const pts = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2, r = i % 2 ? 34 : 37
    return `${37 + Math.cos(a) * r},${37 + Math.sin(a) * r}`
  }).join(' ')
  return (
    <svg className={className} viewBox="0 0 74 74" role="img" aria-label={label}>
      <polygon points={pts} fill="#2f5a35" />
      <circle cx="37" cy="37" r="27" fill="none" stroke="#f6ecd9" strokeWidth="1.2" strokeDasharray="2 3" />
      <path d="M23 38h28c0 8-6 13-14 13s-14-5-14-13Z" fill="#f6ecd9" />
      <path d="M28 38c1.5-5 5-8 9-8s7.5 3 9 8" fill="#e8a33d" />
    </svg>
  )
}

export function Check() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
