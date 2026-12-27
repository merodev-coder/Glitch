import { useRef, useState } from 'react'
import { ArrowRight, Upload, X } from 'lucide-react'
import { icons, names, uid, memberEvent } from './model'
import { validate, type Flow, type Kind } from '../flow'

const kinds: Kind[] = ['command', 'userMenu', 'messageMenu', 'join']
const hints = [
  'Type / in chat',
  'Select a member → Apps',
  'Select a message → Apps',
  'When members join, leave or boost',
]
const examples: Partial<Record<Kind, string>> = {
  userMenu: 'Right-click a member and choose Apps → Say hello. Add a reply that greets the selected member.',
  messageMenu: 'Right-click a message and choose Apps → Flag for review. Send a note to your staff channel.',
  join: 'When someone joins, send a greeting in #welcome and point them to #rules.',
  leave: 'When someone leaves, post a departure notice in a private staff channel.',
  boost: 'When someone boosts the server, thank them in #general.',
}
export default function Setup({ start, cancel }: { start: (flow: Flow) => void; cancel: () => void }) {
  const [kind, pick] = useState<Kind>('command')
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const event = memberEvent(kind)
  const slash = kind === 'command'
  const file = useRef<HTMLInputElement>(null)
  const [error, report] = useState('')
  async function readTemplate(source: File) {
    if (source.size > 256000) {
      report('Choose a Glitch file under 256 KB.')
      return
    }
    try {
      const flow: Flow = JSON.parse(await source.text())
      const errors = validate(flow)
      if (errors.length) {
        report(errors[0])
        return
      }
      // Use fresh IDs so the import can never overwrite a saved feature.
      const ids = new Map(flow.nodes.map((n) => [n.id, uid()]))
      start({
        id: uid(),
        name: flow.name,
        enabled: false,
        nodes: flow.nodes.map(({ id, type, data, x, y }) => ({ id: ids.get(id)!, type, data, x, y })),
        edges: flow.edges.map(({ source, target, port }) => ({
          id: uid(),
          source: ids.get(source)!,
          target: ids.get(target)!,
          port,
        })),
      })
    } catch {
      report('Choose a valid Glitch feature file.')
    }
  }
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
        <p>Choose what starts the feature. Next, connect an action and test it before saving.</p>
        <div className="choices">
          {kinds.map((k, i) => {
            const Icon = icons[k]
            return (
              <button
                type="button"
                key={k}
                aria-pressed={kind === k || (k === 'join' && event)}
                onClick={() => pick(k === 'join' && event ? kind : k)}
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
              <option value="boost">Member boosts</option>
            </select>
          </label>
        )}
        <div className="setup-example" role="status">
          <strong>{slash ? 'In Discord' : 'Example'}</strong>
          {slash ? (
            <>
              Type <b>/{name.trim() || 'suggest'}</b> in chat.{' '}
              {desc.trim() ||
                (name.trim()
                  ? 'Add a description so members know when to use it.'
                  : 'For example, send a member’s idea to #suggestions.')}
            </>
          ) : (
            examples[kind]
          )}
        </div>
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
        {error && (
          <div role="alert" className="warn">
            {error}
          </div>
        )}
        <small id="import-help" className="import-help">
          Import opens a Glitch JSON export as a new, disabled copy. Review the actions and channels before
          turning it on.
        </small>
        <div className="row end wrap">
          <input
            type="file"
            hidden
            accept=".json"
            ref={file}
            onChange={(e) => {
              const source = e.target.files?.[0]
              if (source) void readTemplate(source)
              e.target.value = ''
            }}
          />
          <button
            type="button"
            aria-describedby="import-help"
            className="btn"
            onClick={() => file.current?.click()}
          >
            <Upload />
            Import
          </button>
          <div className="grow" />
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
