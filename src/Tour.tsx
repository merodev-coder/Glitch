import { useState } from 'react'
import { ArrowUpRight, Check, Lock, LockOpen, ShieldCheck, Dices, Scissors, Hand, Gem } from 'lucide-react'
import { categories, directory } from '../directory'
import './tour.css'

const examples = [
  {
    name: 'Pixel Club',
    channel: 'art',
    traffic: [25, 45, 12, 70, 47, 80, 92],
    modules: ['Community', 'Rewards', 'Play'],
  },
  {
    name: 'Night Shift',
    channel: 'squad',
    traffic: [82, 60, 30, 45, 16, 48, 75],
    modules: ['Play', 'Moderation', 'Tools'],
  },
  {
    name: 'Study Hall',
    channel: 'library',
    traffic: [35, 70, 87, 20, 72, 30, 18],
    modules: ['Moderation', 'Community', 'Tools'],
  },
]
export function Controls() {
  const [chosen, select] = useState(0)
  const [settings, set] = useState(examples.map((e) => e.modules))
  const active = settings[chosen]
  const example = examples[chosen]
  const count = directory.filter((c) => active.includes(c.category)).length
  return (
    <section id="lp-controls" className="grid tour reverse" tabIndex={-1}>
      <div>
        <span className="eyebrow">02 / Dashboard preview</span>
        <h2>Your server, your rules.</h2>
        <p>Pick a sample community. Switch modules on and off to see how the command list changes.</p>
      </div>
      <div className="console">
        <div className="chooser">
          {examples.map((e, i) => (
            <button key={e.name} aria-pressed={i === chosen} onClick={() => select(i)}>
              {e.name}
            </button>
          ))}
        </div>
        <div className="readout">
          <div>
            <small># {example.channel} / messages</small>
            <div className="spark" aria-label="Sample message activity over seven days">
              {example.traffic.map((v, i) => (
                <span key={i} style={{ height: v + '%' }} title={v + ' messages'} />
              ))}
            </div>
            <small>Last 7 days</small>
          </div>
          <div>
            <output aria-live="polite">{count} commands</output>
            {example.modules.map((m) => (
              <button
                key={m}
                role="switch"
                aria-checked={active.includes(m)}
                onClick={() =>
                  set(
                    settings.map((list, i) =>
                      i !== chosen ? list : list.includes(m) ? list.filter((x) => x !== m) : [...list, m],
                    ),
                  )
                }
              >
                {m}
                <i />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

export function GuardDemo() {
  const [locked, lock] = useState(false)
  const [seconds, set] = useState(10)
  return (
    <section id="lp-guard" className="grid tour" tabIndex={-1}>
      <div>
        <span className="eyebrow">03 / Moderation</span>
        <h2>Give chat a breather.</h2>
        <p>
          Space out messages with slowmode. If a conversation needs a full pause, lock the channel until your
          team is ready.
        </p>
      </div>
      <div className="console">
        <div className="strip">
          <ShieldCheck size={18} /> # general <small>Simulation</small>
        </div>
        <div className="control">
          <label htmlFor="interval">Slowmode</label>
          <select id="interval" value={seconds} disabled={locked} onChange={(e) => set(+e.target.value)}>
            {[0, 5, 10, 30, 60].map((s) => (
              <option key={s} value={s}>
                {s ? s + ' seconds' : 'Off'}
              </option>
            ))}
          </select>
        </div>
        <div className="control">
          <code>{locked ? '/lock #general' : '/slowmode #general ' + seconds}</code>
          <button className="lp-link" onClick={() => lock(!locked)}>
            {locked ? (
              <>
                <LockOpen size={16} />
                Unlock
              </>
            ) : (
              <>
                <Lock size={16} />
                Lock
              </>
            )}
          </button>
        </div>
        <div className="status" role="status">
          {locked
            ? 'Channel locked for @everyone.'
            : seconds
              ? 'Members can post once every ' + seconds + ' seconds.'
              : 'Members can post without a delay.'}
        </div>
      </div>
    </section>
  )
}

const moves = ['Rock', 'Paper', 'Scissors']
export function GameDemo() {
  const [round, play] = useState<number[]>([])
  const [you, bot] = round
  return (
    <section id="lp-game" className="grid tour reverse" tabIndex={-1}>
      <div>
        <span className="eyebrow">07 / Games</span>
        <h2>Best of three?</h2>
        <p>Try a round of rock, paper, scissors against Glitch. Type /rps in Discord to play in chat.</p>
      </div>
      <div className="console">
        <div className="strip">
          <Dices size={18} /> /rps <small>Practice</small>
        </div>
        <div className="arena" aria-live="polite">
          {round.length ? (
            <>
              <small>
                You chose {moves[you]} · Glitch chose {moves[bot]}
              </small>
              <strong>
                {you === bot ? 'Draw.' : (you - bot + 3) % 3 === 1 ? 'You win!' : 'Glitch wins.'}
              </strong>
            </>
          ) : (
            <strong>Pick your move.</strong>
          )}
        </div>
        <div className="chooser">
          {[Gem, Hand, Scissors].map((Icon, i) => (
            <button key={i} aria-pressed={you === i} onClick={() => play([i, Math.floor(Math.random() * 3)])}>
              <Icon size={16} />
              {moves[i]}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

export function FreePlan({ start }: { start: () => void }) {
  return (
    <section id="lp-free" className="grid tour" tabIndex={-1}>
      <div>
        <span className="eyebrow">08 / Pricing</span>
        <h2>One plan. Free.</h2>
        <p>Everyone gets the full toolkit. Earn themes by joining in.</p>
      </div>
      <div className="console">
        <div className="strip">
          Glitch <small>$0 / month</small>
        </div>
        {[
          `${directory.length} built-in commands across ${categories.length} categories`,
          'Visual workflow editor',
          'Member levels, leaderboards and themes',
        ].map((line) => (
          <div className="benefit" key={line}>
            <Check size={16} />
            {line}
          </div>
        ))}
        <div className="control">
          <small>Hosting costs may apply if you run your own instance.</small>
          <button className="lp-link" onClick={start}>
            Get started <ArrowUpRight size={16} />
          </button>
        </div>
      </div>
    </section>
  )
}
