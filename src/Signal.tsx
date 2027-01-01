import { useEffect, useRef, useState } from 'react'
import { Search, Check, Copy, ChevronLeft, ChevronRight } from 'lucide-react'
import { directory, categories, slashPath } from '../directory'
import { useCopyFeedback } from './components/use-copy-feedback'

export function Signal({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const exhibit = useRef<ReturnType<typeof import('./exhibit').mount> | null>(null)
  const stopped = useRef(paused)
  useEffect(() => {
    stopped.current = paused
    exhibit.current?.pause(paused)
  }, [paused])
  const [fallback, failed] = useState(false)
  useEffect(() => {
    let disposed = false
    import('./exhibit')
      .then(({ mount }) => {
        if (!disposed && ref.current) exhibit.current = mount(ref.current, stopped.current)
      })
      .catch(() => {
        if (!disposed) failed(true)
      })
    return () => {
      disposed = true
      exhibit.current?.dispose()
      exhibit.current = null
    }
  }, [])
  return (
    <div className="signal" role="img" aria-label="Glitch, a floating pixel hood with two blinking eyes">
      {fallback ? <div className="fallback">▪ ▪</div> : <canvas ref={ref} />}
    </div>
  )
}

export function Explorer() {
  const [query, search] = useState(''),
    [category, select] = useState('All'),
    [page, go] = useState(0),
    [detail, focus] = useState('')
  const { state, activeKey, copy } = useCopyFeedback()
  const matches = directory.filter(
    (c) =>
      (category === 'All' || category === c.category) &&
      [c.name, c.category, c.description]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase().replace(/^\//, '')),
  )
  const list = matches.slice(page * 5, page * 5 + 5),
    active = list.find((c) => c.name === detail) ?? list[0]
  function reset() {
    go(0)
    focus('')
  }
  return (
    <section className="grid catalog" id="lp-commands" tabIndex={-1}>
      <div className="wide">
        <span className="eyebrow">04 / Command library</span>
        <h2>Find your next command.</h2>
      </div>
      <div className="wide filters">
        <label>
          <Search size={17} />
          <input
            aria-label="Search commands"
            type="search"
            placeholder={'Search ' + directory.length + ' commands'}
            value={query}
            onChange={(e) => {
              search(e.target.value)
              reset()
            }}
          />
        </label>
        <div>
          {['All', ...categories].map((c) => (
            <button
              key={c}
              aria-pressed={category === c}
              onClick={() => {
                select(c)
                reset()
              }}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      {active ? (
        <>
          <div className="rows">
            {list.map((c) => (
              <button
                key={c.name}
                aria-pressed={active === c}
                onClick={() => {
                  focus(c.name)
                  if (matchMedia('(max-width:840px)').matches)
                    requestAnimationFrame(() =>
                      document.querySelector('.spec')?.scrollIntoView({ block: 'nearest' }),
                    )
                }}
              >
                <strong>{slashPath(c.name)}</strong>
                <small>{c.category}</small>
                <ChevronRight size={16} />
              </button>
            ))}
            <div className="pages">
              <span aria-live="polite">
                {page * 5 + 1}–{page * 5 + list.length} of {matches.length}
              </span>
              <button disabled={!page} aria-label="Previous commands" onClick={() => go(page - 1)}>
                <ChevronLeft size={17} />
              </button>
              <button
                disabled={(page + 1) * 5 >= matches.length}
                aria-label="Next commands"
                onClick={() => go(page + 1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
          <article aria-live="polite" className="spec" key={active.name}>
            <span className="eyebrow">{active.category}</span>
            <h3>{slashPath(active.name)}</h3>
            <p>{active.description}</p>
            <div>
              <code>
                {active.usage?.replace('/' + active.name, slashPath(active.name)) ??
                  slashPath(active.name)}
              </code>
              <button
                aria-label={'Copy /' + active.name}
                onClick={() => copy(slashPath(active.name), active.name)}
              >
                {state === 'copied' && activeKey === active.name ? (
                  <Check size={18} />
                ) : (
                  <Copy size={18} />
                )}
              </button>
            </div>
            <small>Type /{active.name} in Discord and choose the Glitch command.</small>
          </article>
        </>
      ) : (
        <div className="wide empty">
          No matching commands.{' '}
          <button
            onClick={() => {
              search('')
              select('All')
              reset()
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </section>
  )
}
export function LevelDemo() {
  const [level, set] = useState(5)
  return (
    <div className="level-art">
      <span className="eyebrow">Level preview</span>
      <div>
        <img src="/glitch-mono.png" alt="" />
        <strong>Level {level}</strong>
        <b key={level}>+{level % 5 === 0 ? 125 : 25} points</b>
      </div>
      <input
        type="range"
        aria-label="Preview a level"
        min="1"
        max="20"
        value={level}
        onChange={(e) => set(+e.target.value)}
      />
      <small>
        {level * 100} XP · {level % 5 === 0 ? 'Milestone bonus included' : 'Drag to preview each reward'}
      </small>
    </div>
  )
}
