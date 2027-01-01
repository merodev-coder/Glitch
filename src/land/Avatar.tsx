import { useState } from 'react'
import { item, slots, wardrobe, type Look, type Wallet, type Slot } from '../../land-model'
export function Avatar({ look: l, walk = false }: { look: Look; walk?: boolean }) {
  const hue = (s: Slot, colors: string[]) => colors[l[s] || 0]
  const skin = hue('Skin', ['#efac70', '#a36643', '#ffe3c6', '#cb8353', '#633625', '#f9b7a5']),
    hair = hue('Hair', ['#272838', '#bd5225', '#e7efff', '#fa76b5', '#432d31'])
  return (
    <svg
      viewBox="0 0 80 108"
      className={walk ? 'gl-walk' : ''}
      stroke="#181627"
      strokeWidth="2.5"
      strokeLinejoin="round"
    >
      {[0, 1].map((i) => (
        <g key={i} className={'gl-leg' + i}>
          <rect
            x={22 + i * 19}
            y="78"
            width="17"
            height="21"
            rx="5"
            fill={hue('Pants', ['#232042', '#4676be', '#536c38', '#872c75'])}
          />
          <rect
            x={18 + i * 21}
            y="95"
            width="22"
            height="10"
            rx="4"
            fill={hue('Shoes', ['white', '#444', '#a6f93c', '#e73e4d'])}
          />
        </g>
      ))}
      <rect x="11" y="62" width="58" height="20" rx="9" fill={skin} />
      <path
        d="M24 53H56L71 62L65 73L58 71V86H22V71L15 73L9 62Z"
        fill={hue('Shirt', ['white', '#3bdad1', '#ff395a', '#865def', '#ffbe39'])}
      />
      <path d="M34 66h5v5h6v6h-6v-5h-5z" fill="#15151c" stroke="none" />
      {l.Watch ? (
        <circle cx="64" cy="76" r="6" fill={hue('Watch', ['', '#ddd', '#ffc222', '#42ffb8'])} />
      ) : null}
      <rect x="11" y="11" width="58" height="46" rx="17" fill={skin} />
      <path
        d={
          [
            'M10 37L6 22L14 8L29 10L38 2L61 6L73 19L70 36L57 21L49 27L39 19L18 24Z',
            'M9 38Q-4 8 25 9Q38 -4 55 8Q80 10 68 38L56 20Q32 31 20 21Z',
            'M9 35L3 15L20 19L17 4L33 12L46 2L51 10L68 6L72 32L57 20L30 29L32 19Z',
            'M10 42Q-2 2 28 8Q47 -4 66 12L74 51L63 45L53 20L18 29L16 50Z',
            'M11 25Q16 3 41 7Q66 7 69 25L54 18H25Z',
          ][l.Hair || 0]
        }
        fill={hair}
      />
      <path d="M27 34v6" strokeWidth="6" strokeLinecap="round" />
      <path d={l.Face === 1 ? 'M48 37h9' : 'M53 34v6'} strokeWidth="6" strokeLinecap="round" />
      <path d={l.Face === 2 ? 'M34 49h12M22 27l11 4M58 27l-11 4' : 'M35 46q5 6 10 0'} fill="none" />
      {l.Face === 3 && <path d="M18 44h10m24 0h10" stroke="#fa737f" strokeWidth="5" />}
      {l.Mask ? (
        <path
          d="M17 42L41 39L63 42L57 55L40 59L22 55Z"
          fill={hue('Mask', ['', '#313142', '#41fad0', '#bf52ff'])}
        />
      ) : null}
      {l.Glasses === 2 ? (
        <>
          <circle cx="27" cy="36" r="10" fill="none" />
          <circle cx="53" cy="36" r="10" fill="none" />
          <path d="M37 35h6" />
        </>
      ) : l.Glasses ? (
        <path d="M14 30H66L62 43H46L40 36L34 43H18Z" fill={l.Glasses === 1 ? '#232231' : '#55eaff'} />
      ) : null}
    </svg>
  )
}
export function Closet({ w, buy }: { w: Wallet; buy: (s: string) => void }) {
  const [slot, pick] = useState<Slot>('Shirt'),
    [idx, preview] = useState(w.look.Shirt ?? 0)
  const sku = slot + '-' + idx,
    cost = w.items.includes(sku) ? 0 : item(sku).price
  return (
    <div className="gl-closet">
      <div>
        <Avatar look={{ ...w.look, [slot]: idx }} />
        <p>
          {w.bonus} demo · {w.points} earned
        </p>
      </div>
      <section>
        <div className="gl-tabs">
          {slots.map((s) => (
            <button
              key={s}
              aria-pressed={slot === s}
              onClick={() => {
                pick(s)
                preview(w.look[s] ?? 0)
              }}
            >
              {s}
            </button>
          ))}
        </div>
        {wardrobe[slot].map((x, i) => (
          <button className="gl-option" key={x} aria-pressed={idx === i} onClick={() => preview(i)}>
            {x}
            <span>
              {(w.look[slot] ?? 0) === i
                ? 'Equipped'
                : w.items.includes(slot + '-' + i)
                  ? 'Owned'
                  : item(slot + '-' + i).price + ' pts'}
            </span>
          </button>
        ))}
        <button
          className="gl-primary"
          disabled={cost > w.bonus + w.points || (w.look[slot] ?? 0) === idx}
          onClick={() => buy(sku)}
        >
          {cost ? 'Buy & wear · ' + cost + ' pts' : 'Equip'}
        </button>
        <p>
          {cost > w.bonus
            ? 'Uses ' + (cost - w.bonus) + ' earned points.'
            : 'Demo points are spent first.'}{' '}
          Earn with /daily or /work. Try /give points for demo credit.
        </p>
      </section>
    </div>
  )
}
