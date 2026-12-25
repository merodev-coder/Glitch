import { useLayoutEffect, useState } from 'react'
import { ArrowLeft, Play, Check, Undo2, Redo2, X, Workflow, Settings2 } from 'lucide-react'
import { validate, type Flow } from '../flow'
import { triggerOf, names, type Bot } from './model'
import Canvas from './Canvas'
import Inspector from './Inspector'
import Preview from './Preview'
import './builder.css'

type Props = {
  initial: Flow
  bot: Bot
  existing: boolean
  save: (flow: Flow) => Promise<void>
  back: () => void
}
export default function Builder({ initial, bot, existing, save, back }: Props) {
  const [flow, set] = useState(initial)
  const [past, history] = useState<Flow[]>([])
  const [future, redo] = useState<Flow[]>([])
  const [baseline, snapshot] = useState<Flow | undefined>(existing ? initial : undefined)
  const [selected, select] = useState<string | undefined>(triggerOf(initial).id)
  const [show, display] = useState(false)
  const [test, preview] = useState(false)
  const [error, report] = useState('')
  const [busy, pending] = useState(false)
  const issues = validate(flow)
  const start = triggerOf(flow)
  const block = flow.nodes.find((n) => n.id === selected)
  const dirty = baseline !== flow
  useLayoutEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  function change(next: Flow) {
    history([...past.slice(-79), flow])
    redo([])
    set(next)
    report('')
  }
  function focus(id?: string) {
    select(id)
    preview(false)
    display(!!id)
  }
  async function submit() {
    if (issues.length) {
      report(issues.join(' '))
      return
    }
    pending(true)
    try {
      await save(flow)
      snapshot(flow)
      report('')
    } catch (e) {
      report((e as Error).message)
    } finally {
      pending(false)
    }
  }
  function remove() {
    if (!block || block === start) return
    const next = flow.edges.find((e) => e.source === block.id && e.port === 'then')
    change({
      ...flow,
      nodes: flow.nodes.filter((n) => n !== block),
      edges: flow.edges
        .filter((e) => e.source !== block.id && (next || e.target !== block.id))
        .map((e) => (e.target === block.id ? { ...e, target: next!.target } : e)),
    })
    focus()
  }
  return (
    <div className="builder">
      <header className="row">
        <button
          className="icon"
          title="Back to features"
          onClick={() => {
            if (!dirty || confirm('Discard unsaved changes?')) back()
          }}
        >
          <ArrowLeft />
        </button>
        <img width="32" src="/avatar.png" alt="Glitch" />
        <input
          className="flow-name"
          aria-label="Feature name"
          maxLength={100}
          value={flow.name}
          onChange={(e) => change({ ...flow, name: e.target.value })}
        />
        <div className="grow" />
        <button
          className="icon"
          disabled={!past.length}
          title="Undo"
          onClick={() => {
            redo([flow, ...future])
            set(past.at(-1)!)
            history(past.slice(0, -1))
            report('')
          }}
        >
          <Undo2 />
        </button>
        <button
          className="icon"
          disabled={!future.length}
          title="Redo"
          onClick={() => {
            history([...past, flow])
            set(future[0])
            redo(future.slice(1))
            report('')
          }}
        >
          <Redo2 />
        </button>
        <label className="row toggle">
          <input
            type="checkbox"
            checked={flow.enabled}
            onChange={(e) => change({ ...flow, enabled: e.target.checked })}
          />
          {flow.enabled ? 'On' : 'Off'}
        </label>
        <button
          className="btn"
          onClick={() => {
            preview(true)
            display(true)
          }}
        >
          <Play />
          Test
        </button>
        <button className="btn primary" disabled={busy || !dirty} onClick={submit}>
          <Check />
          {busy ? 'Saving…' : dirty ? 'Save' : 'Saved'}
        </button>
      </header>
      <div className="studio">
        <aside className="outline">
          <h3 className="row">
            <Workflow /> Workflow
          </h3>
          {flow.nodes.map((n, i) => (
            <button
              className={n.id === selected && !test ? 'active' : ''}
              key={n.id}
              onClick={() => focus(n.id)}
            >
              <small>{String(i + 1).padStart(2, '0')}</small>
              {names[n.type]}
            </button>
          ))}
          <p>Use + below a block to add the next step. Drag between dots to reconnect.</p>
        </aside>
        <Canvas flow={flow} change={change} selected={test ? undefined : selected} select={focus} />
        <aside className={'inspector ' + (show ? 'shown' : '')}>
          <div className="row spread panel-head">
            <button
              className={'btn ' + (!test ? 'active' : '')}
              onClick={() => focus(block?.id || start.id)}
            >
              <Settings2 />
              Edit
            </button>
            <button className={'btn ' + (test ? 'active' : '')} onClick={() => preview(true)}>
              <Play />
              Test run
            </button>
            <button className="icon dismiss" aria-label="Close inspector" onClick={() => display(false)}>
              <X />
            </button>
          </div>
          {test ? (
            <Preview flow={flow} bot={bot} />
          ) : block ? (
            <Inspector
              key={block.id}
              block={block}
              start={start}
              bot={bot}
              edit={(data) =>
                change({ ...flow, nodes: flow.nodes.map((n) => (n === block ? { ...n, data } : n)) })
              }
              remove={remove}
            />
          ) : (
            <p>Select a block to edit its settings.</p>
          )}
        </aside>
      </div>
      <footer className="row spread">
        <span role="status" className={error || issues.length || bot.error ? 'warn' : ''}>
          {error ||
            issues[0] ||
            bot.error ||
            (dirty
              ? 'Unsaved changes'
              : flow.enabled && bot.connected
                ? 'Synced to Discord'
                : flow.enabled
                  ? 'Saved locally · Connect Discord to run'
                  : 'Saved · Paused')}
        </span>
        <small>
          {flow.nodes.length} blocks · {bot.connected ? bot.server : 'Local workspace'}
        </small>
      </footer>
    </div>
  )
}
