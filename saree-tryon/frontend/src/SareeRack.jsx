import { useState } from 'react'

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

/** Sarees hanging on a rail. Tapping one is the whole interaction. */
export default function SareeRack({ sarees, selected, tried, busy, onPick }) {
  const [category, setCategory] = useState('')
  const categories = [...new Set(sarees.map((s) => s.category).filter(Boolean))]
  const shown = category ? sarees.filter((s) => s.category === category) : sarees

  return (
    <section aria-label="Sarees" className="flex min-h-0 flex-col bg-ivory text-maroon-deep landscape:h-full">
      {categories.length > 1 && (
        <div className="flex shrink-0 gap-2 overflow-x-auto px-4 pt-3 pb-2 [scrollbar-width:none]">
          {['', ...categories].map((c) => (
            <button key={c} onClick={() => setCategory(c)} aria-pressed={c === category}
              className={`min-h-11 shrink-0 rounded-lg px-4 font-semibold ${c === category ? 'bg-maroon text-ivory' : 'bg-beige/60'}`}>
              {c || 'All sarees'}
            </button>
          ))}
        </div>
      )}
      <ul className="flex gap-3 overflow-x-auto px-4 pt-2 pb-4 landscape:grid landscape:min-h-0 landscape:flex-1 landscape:auto-rows-max landscape:grid-cols-2 landscape:gap-4 landscape:overflow-y-auto xl:landscape:grid-cols-3">
        {shown.map((s) => (
          <li key={s.id} className="w-28 shrink-0 sm:w-40 landscape:w-auto">
            <button onClick={() => onPick(s)} disabled={busy} aria-pressed={selected === s.id}
              className="group block w-full text-left disabled:cursor-wait">
              <span className={`block overflow-hidden rounded-b-lg border-t-[6px] border-gold-deep transition-shadow ${selected === s.id ? 'ring-4 ring-maroon' : ''}`}>
                <img src={s.image} alt="" loading="lazy"
                  className={`aspect-[3/4] w-full object-cover transition duration-300 group-active:scale-105 ${busy && selected !== s.id ? 'opacity-50' : ''}`} />
              </span>
              <span className="mt-2 block leading-tight font-semibold">{s.name}</span>
              <span className="block text-gold-deep">
                {s.price ? rupees.format(s.price) : ''}{tried.includes(s.id) && <span className="block text-maroon">Tried on you</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {sarees.length === 0 && <p className="p-6 text-lg">No sarees yet. Copy saree photos into the “sarees” folder and refresh.</p>}
    </section>
  )
}
