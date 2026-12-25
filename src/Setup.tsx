import { useState } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { icons, names, uid } from './model'
import type { Flow, Kind } from '../flow'

const kinds: Kind[] = ['command', 'userMenu', 'messageMenu', 'join']
const hints = [
  'Members type a slash',
  'On a member profile',
  'On a message',
  'When members join or leave',
]
export default function Setup({ start, cancel }: { start: (flow: Flow) => void; cancel: () => void }) {
  const [kind, pick] = useState<Kind>('command')
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const event = kind === 'join' || kind === 'leave'
  const slash = kind === 'command'
  return (
    <div className="shade">
      <form
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Set up your command"
        onKeyDown={(e) => {
          if (e.key === 'Escape') cancel()
        }}
        onSubmit={(e) => {
          e.preventDefault()
          const data: Record<string, string> = {}
          if (!event) data.name = name.trim()
          if (slash) Object.assign(data, { description: desc.trim(), input: 'none' })
          start({
            id: uid(),
            name: name.trim() || names[kind],
            enabled: true,
            nodes: [{ id: uid(), x: 0, y: 0, type: kind, data }],
            edges: [],
          })
        }}
      >
        <div className="row spread">
          <h2>Set up your feature</h2>
          <button type="button" className="icon" aria-label="Close" onClick={cancel}>
            <X />
          </button>
        </div>
        <p>Choose how your feature starts.</p>
        <div className="choices">
          {kinds.map((k, i) => {
            const Icon = icons[k]
            return (
              <button
                type="button"
                key={k}
                aria-pressed={kind === k || (k === 'join' && event)}
                onClick={() => pick(k)}
              >
                <Icon />
                <span>
                  {k === 'join' ? 'Event' : names[k]}
                  <small>{hints[i]}</small>
                </span>
              </button>
            )
          })}
        </div>
        {event && (
          <label className="field">
            Event
            <select value={kind} onChange={(e) => pick(e.target.value as Kind)}>
              <option value="join">Member joins</option>
              <option value="leave">Member leaves</option>
            </select>
          </label>
        )}
        <label className="field">
          Name
          <input
            autoFocus
            required={!event}
            maxLength={32}
            pattern={slash ? '[a-z0-9_\\-]+' : undefined}
            title={slash ? 'Lowercase letters, digits, underscores or dashes' : undefined}
            placeholder={event ? names[kind] : slash ? 'suggest' : 'Save for later'}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {slash && (
          <label className="field">
            Description
            <input
              required
              maxLength={100}
              placeholder="Send your idea to the team"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
          </label>
        )}
        <div className="row end">
          <button className="btn" type="button" onClick={cancel}>
            Cancel
          </button>
          <button className="btn primary">
            Start building <ArrowRight />
          </button>
        </div>
      </form>
    </div>
  )
}
