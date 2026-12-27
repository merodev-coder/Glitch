import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useRef, useState } from 'react'
import { Plus, X, Search, Blocks, Workflow } from 'lucide-react'
import { type Block, type Flow, type Kind, type Link } from '../flow'
import {
  icons,
  names,
  title,
  detail,
  actions,
  triggers,
  uid,
  newAction,
  triggerOf,
  memberEvent,
} from './model'

type Port = Link['port']
type Visual = Node<{ block: Block; ports: Port[]; add: (port: Port) => void }, 'visual'>
function Card({ data: { block: n, ports, add }, selected }: NodeProps<Visual>) {
  const Icon = icons[n.type]
  const trigger = triggers.includes(n.type)
  const exits: Port[] =
    n.type === 'condition'
      ? ['yes', 'no']
      : ['send', 'dm', 'react', 'role'].includes(n.type)
        ? ['then', 'fail']
        : ['then']
  return (
    <div className={'block ' + (selected ? 'chosen ' : '') + (trigger ? 'trigger' : n.type)}>
      {!trigger && <Handle type="target" position={Position.Top} />}
      <div className="row">
        <i>
          <Icon />
        </i>
        <div>
          <strong>{title(n)}</strong>
          <small>{detail(n)}</small>
        </div>
      </div>
      <div className="exits">
        {exits.map((port, i) => (
          <div key={port} className={port === 'fail' ? 'warn' : ''}>
            {port === 'fail' ? 'If it fails' : port}
            <Handle
              id={port}
              style={{ left: exits.length === 1 ? '50%' : i ? '75%' : '25%' }}
              type="source"
              position={Position.Bottom}
            />
            {!ports.includes(port) && (
              <button
                className="nodrag"
                title={'Add after ' + title(n) + ' · ' + port}
                onClick={(e) => {
                  e.stopPropagation()
                  add(port)
                }}
              >
                <Plus />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
const nodeTypes = { visual: Card }
type Props = {
  flow: Flow
  selected?: string
  select: (id?: string) => void
  change: (flow: Flow) => void
}
export default function Canvas({ flow, selected, select, change }: Props) {
  const [picker, pick] = useState<{ id: string; port: Port }>()
  const [query, search] = useState('')
  const [filter, filterBy] = useState('')
  const [branch, chooseBranch] = useState<'yes' | 'no'>('yes')
  const [drag, move] = useState<{ id: string; x: number; y: number }>()
  const [edge, chooseEdge] = useState<string>()
  const view = useRef<ReactFlowInstance<Visual> | null>(null)
  const start = triggerOf(flow)
  const event = memberEvent(start.type)
  const anchor = flow.nodes.find((n) => n.id === selected) || flow.nodes.at(-1)!
  function add(kind: Kind) {
    const from = flow.nodes.find((n) => n.id === picker?.id) || anchor
    const port = picker?.port || (from.type === 'condition' ? branch : 'then')
    const outgoing = flow.edges.find((e) => e.source === from.id && e.port === port)
    const next = newAction(kind, event)
    next.x = from.x + (port === 'then' ? 0 : port === 'yes' ? -140 : port === 'fail' ? 270 : 140)
    next.y = from.y + 164
    const shifted = flow.nodes.map((n) => (outgoing && n.y > from.y ? { ...n, y: n.y + 164 } : n))
    while (shifted.some((n) => Math.abs(n.x - next.x) < 244 && Math.abs(n.y - next.y) < 135))
      next.x += port === 'yes' ? -266 : 266
    const after: Port = kind === 'condition' ? 'yes' : 'then'
    const edges = flow.edges.map((e) => (e === outgoing ? { ...e, source: next.id, port: after } : e))
    change({
      ...flow,
      nodes: [...shifted, next],
      edges: [...edges, { id: uid(), source: from.id, target: next.id, port }],
    })
    select(next.id)
    pick(undefined)
    view.current?.setCenter(next.x + 115, next.y - 12, { zoom: 1, duration: 240 })
  }
  const nodes: Visual[] = flow.nodes.map((block) => ({
    id: block.id,
    type: 'visual',
    position: drag?.id === block.id ? { x: drag.x, y: drag.y } : { x: block.x, y: block.y },
    selected: selected === block.id,
    ariaLabel: title(block),
    data: {
      block,
      ports: flow.edges.filter((e) => e.source === block.id).map((e) => e.port),
      add: (port) => {
        pick({ id: block.id, port })
        search('')
      },
    },
  }))
  const choices = actions.filter(
    (k) =>
      !(
        (event && k === 'reply') ||
        (start.type === 'leave' && k === 'dm') ||
        (k === 'role' && !['join', 'boost'].includes(start.type))
      ) && names[k].toLowerCase().includes((picker ? query : filter).toLowerCase()),
  )
  return (
    <>
      <aside className="outline">
        <h3 className="row">
          <Blocks /> Blocks
        </h3>
        <input
          type="search"
          placeholder="Search blocks…"
          aria-label="Search blocks"
          value={filter}
          onChange={(e) => filterBy(e.target.value)}
        />
        <p>Insert after {title(anchor)}</p>
        {anchor.type === 'condition' && (
          <select
            aria-label="Branch"
            value={branch}
            onChange={(e) => chooseBranch(e.target.value === 'no' ? 'no' : 'yes')}
          >
            <option value="yes">Yes branch</option>
            <option value="no">No branch</option>
          </select>
        )}
        {choices.map((k) => {
          const Icon = icons[k]
          return (
            <button key={k} aria-label={'Insert ' + names[k]} onClick={() => add(k)}>
              <Icon />
              {names[k]}
            </button>
          )
        })}
        {!choices.length && <p>No matches.</p>}
        <h3 className="row">
          <Workflow /> Workflow
        </h3>
        {[...flow.nodes]
          .sort((a, b) => a.y - b.y || a.x - b.x)
          .map((n, i) => (
            <button
              key={n.id}
              className={selected === n.id ? 'active' : ''}
              onClick={() => {
                select(n.id)
                view.current?.setCenter(n.x + 115, n.y + 46, { zoom: 1, duration: 200 })
              }}
            >
              <small>{String(i + 1).padStart(2, '0')}</small>
              {names[n.type]}
            </button>
          ))}
        <p>Use + below a block to add the next step. Drag between dots to reconnect.</p>
      </aside>
      <div className="canvas">
        <ReactFlow<Visual>
          nodes={nodes}
          nodeTypes={nodeTypes}
          edges={flow.edges.map((e) => ({
            ...e,
            type: 'smoothstep',
            style: e.port === 'fail' ? { stroke: '#151614', strokeDasharray: '5 5' } : undefined,
            sourceHandle: e.port,
            selected: e.id === edge,
          }))}
          onInit={(api) => {
            view.current = api
          }}
          colorMode="light"
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1.1, minZoom: 0.58 }}
          minZoom={0.2}
          maxZoom={1.6}
          onNodeClick={(_, n) => {
            select(n.id)
            chooseEdge(undefined)
          }}
          onPaneClick={() => {
            select()
            chooseEdge(undefined)
          }}
          onEdgeClick={(_, e) => chooseEdge(e.id)}
          onNodeDrag={(_, n) => move({ id: n.id, ...n.position })}
          onNodeDragStop={(_, n) => {
            move(undefined)
            change({
              ...flow,
              nodes: flow.nodes.map((b) => (b.id === n.id ? { ...b, ...n.position } : b)),
            })
          }}
          nodesFocusable
          edgesFocusable
          deleteKeyCode={null}
          onConnect={(c) => {
            const port = c.sourceHandle as Port
            if (c.source === c.target || !port) return
            const edges = flow.edges.filter((e) => e.source !== c.source || e.port !== port)
            change({
              ...flow,
              edges: [...edges, { id: uid(), source: c.source, target: c.target, port }],
            })
          }}
        >
          <Background gap={21} size={1.05} color="#aeafa9" />
          <Controls showInteractive={false} fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }} />
        </ReactFlow>
        {edge && (
          <button
            className="btn cut"
            onClick={() => {
              change({ ...flow, edges: flow.edges.filter((e) => e.id !== edge) })
              chooseEdge(undefined)
            }}
          >
            Disconnect <X />
          </button>
        )}
        {picker && (
          <div
            className="shade"
            onClick={() => pick(undefined)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') pick(undefined)
            }}
          >
            <div
              className="modal picker"
              role="dialog"
              aria-label="Add a block"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="row">
                <Search />
                <input
                  autoFocus
                  aria-label="Find a block"
                  placeholder="Find a block…"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <button className="icon" aria-label="Close" onClick={() => pick(undefined)}>
                  <X />
                </button>
              </div>
              {choices.map((k) => {
                const Icon = icons[k]
                return (
                  <button key={k} onClick={() => add(k)}>
                    <Icon />
                    {names[k]}
                  </button>
                )
              })}
              {!choices.length && <p>No matching blocks.</p>}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
