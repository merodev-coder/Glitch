export type Kind =
  | 'command'
  | 'join'
  | 'leave'
  | 'userMenu'
  | 'messageMenu'
  | 'send'
  | 'reply'
  | 'react'
  | 'condition'
  | 'dm'
export type Block = { id: string; type: Kind; x: number; y: number; data: Record<string, string> }
export type Link = { id: string; source: string; target: string; port: 'then' | 'yes' | 'no' }
export type Flow = { id: string; name: string; enabled: boolean; nodes: Block[]; edges: Link[] }
export type Context = {
  user: string
  server: string
  text: string
  channel: string
  userName?: string
  target?: string
}
export type Effect = {
  type: 'send' | 'reply' | 'react' | 'dm'
  message: string
  channel?: string
  private?: boolean
}

const triggers = new Set<Kind>(['command', 'join', 'leave', 'userMenu', 'messageMenu'])
const actions = new Set<Kind>(['send', 'reply', 'react', 'condition', 'dm'])
const fields = ['text', 'server', 'channel', 'user']
const namePattern = /^[a-z0-9_-]{1,32}$/
const placeholder = /\{([a-zA-Z0-9_.-]+)\}/g
const emoji =
  /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
function filled(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max && value.trim() !== ''
}

function checkFields(block: Block, trigger: Block, errors: Set<string>) {
  const { type, data } = block
  const event = trigger.type === 'join' || trigger.type === 'leave'
  const hasText = trigger.type === 'command' && ['required', 'optional'].includes(trigger.data.input)
  const menu = trigger.type === 'userMenu' || trigger.type === 'messageMenu'

  function checkVariables(value: string) {
    for (const [, key] of value.matchAll(placeholder)) {
      if (['user', 'user.name', 'server'].includes(key)) continue
      if (key === 'target' && menu) continue
      if (key === 'channel' && !event) continue
      if (hasText && (key === 'text' || key === 'option.' + (trigger.data.inputName || 'text'))) continue
      errors.add('Variable {' + key + '} is unavailable for this trigger.')
    }
  }

  if (type === 'command') {
    if (!namePattern.test(data.name ?? ''))
      errors.add('Use 1–32 lowercase letters, digits, underscores or dashes for the command name.')
    if (!filled(data.description, 100)) errors.add('Add a command description of up to 100 characters.')
    if (!['none', 'optional', 'required'].includes(data.input))
      errors.add('Choose how to accept command input.')
    if (hasText && data.inputName && !namePattern.test(data.inputName))
      errors.add('Use 1–32 lowercase letters, digits, underscores or dashes for the input name.')
    if (hasText && data.inputDescription && !filled(data.inputDescription, 100))
      errors.add('Use up to 100 characters for the input description.')
  }
  if (menu && block === trigger && !filled(data.name, 32))
    errors.add('Give the menu action a name of up to 32 characters.')
  if (type === 'reply') {
    if (event) errors.add('Member events cannot use Reply. Send a message to a channel instead.')
    if (!['true', 'false'].includes(data.private)) errors.add('Choose whether the reply is private.')
  }
  if (type === 'send') {
    if (!filled(data.channel, 100) || /[\s#]/.test(data.channel))
      errors.add('Choose a destination channel or enter its name without #.')
    if (event && data.channel === 'current') errors.add('Select a specific channel for a member event.')
  }
  if (type === 'dm' && trigger.type === 'leave') errors.add('Cannot message a member after they leave.')
  if (type === 'send' || type === 'dm' || type === 'reply') {
    if (!filled(data.message, 2000)) errors.add('Write a message of 1–2,000 characters.')
    else checkVariables(data.message)
  }
  if (type === 'react' && !emoji.test(data.emoji ?? ''))
    errors.add('Choose a single emoji for each reaction.')
  if (type === 'condition') {
    if (!fields.includes(data.field)) errors.add('Choose a field to check.')
    if (data.field === 'text' && !hasText) errors.add('Enable a command input to check text.')
    if (data.field === 'channel' && event) errors.add('Member events have no current channel.')
    if (!['equals', 'contains', 'empty'].includes(data.operator))
      errors.add('Choose how to compare the field.')
    if (data.operator !== 'empty') {
      if (!filled(data.value, 2000)) errors.add('Enter a comparison value.')
      else checkVariables(data.value)
    }
  }
}

type Exits = Partial<Record<Link['port'], Block>>

// Both the editor and server use this check. Never trust a graph from a saved file or API request.
function inspect(flow: Flow) {
  const errors = new Set<string>()
  const exits = new Map<string, Exits>()
  const nodes = new Map<string, Block>()
  let start: Block | undefined
  function fail(message: string) {
    errors.add(message)
    return { errors, exits, start }
  }

  if (
    !record(flow) ||
    !filled(flow.id, 128) ||
    typeof flow.enabled !== 'boolean' ||
    !Array.isArray(flow.nodes) ||
    !Array.isArray(flow.edges)
  )
    return fail('Invalid workflow.')
  if (!filled(flow.name, 100)) errors.add('Give this workflow a name of up to 100 characters.')
  if (flow.nodes.length > 64 || flow.edges.length > 128) return fail('Use up to 64 blocks per workflow.')
  for (const block of flow.nodes) {
    if (
      !record(block) ||
      !filled(block.id, 128) ||
      nodes.has(block.id) ||
      !Number.isFinite(block.x) ||
      !Number.isFinite(block.y) ||
      !record(block.data) ||
      !Object.values(block.data).every((value) => typeof value === 'string')
    )
      return fail('Invalid or duplicate block.')
    if (triggers.has(block.type)) {
      if (start) return fail('Use exactly one trigger per workflow.')
      start = block
    } else if (!actions.has(block.type)) return fail('Unknown action.')
    nodes.set(block.id, block)
    exits.set(block.id, {})
  }
  if (!start) return fail('Add a trigger to start the workflow.')

  const linkIds = new Set<string>()
  for (const edge of flow.edges) {
    if (!record(edge) || !filled(edge.id, 128) || linkIds.has(edge.id))
      return fail('Invalid or duplicate connection.')
    linkIds.add(edge.id)
    const source = nodes.get(edge.source)
    const target = nodes.get(edge.target)
    if (!source || !target || target === start)
      return fail('A connection must go from an existing block to an action.')
    const ports = exits.get(source.id)!
    if (source.type === 'condition' ? !['yes', 'no'].includes(edge.port) : edge.port !== 'then') {
      return fail('Invalid output for this block.')
    }
    if (ports[edge.port]) return fail('Each output can connect to just one block.')
    ports[edge.port] = target
  }
  if (!exits.get(start.id)!.then) errors.add('Connect your trigger to an action.')
  for (const block of nodes.values()) {
    checkFields(block, start, errors)
    const ports = exits.get(block.id)!
    if (block.type === 'condition' && (!ports.yes || !ports.no))
      errors.add('Connect both Yes and No branches.')
  }

  // A branch can rejoin another. Visit each block at most four times, once per
  // combination of prior send/reply state, even for many nested branches.
  const active = new Set<string>()
  const visited = new Map<string, Set<number>>()
  function visit(block: Block, sent: boolean, replied: boolean) {
    const { id, type } = block
    if (active.has(id)) {
      errors.add('Remove the loop in your workflow.')
      return
    }
    const state = Number(sent) + 2 * Number(replied)
    const seen = visited.get(id) ?? new Set<number>()
    if (seen.has(state)) return
    seen.add(state)
    visited.set(id, seen)
    if (type === 'react' && !sent) errors.add('Send a channel message before adding a reaction.')
    if (type === 'reply' && replied) errors.add('Use only one reply on each path.')
    active.add(id)
    for (const child of Object.values(exits.get(id)!))
      visit(child, sent || type === 'send', replied || type === 'reply')
    active.delete(id)
  }
  visit(start, false, false)
  if (visited.size !== nodes.size)
    errors.add('Connect every block to the trigger or remove unused blocks.')
  return { errors, exits, start }
}

export function validate(flow: Flow): string[] {
  return [...inspect(flow).errors]
}

// Compile only the chosen path. Substitutions are literal, single-pass and never executed.
export function run(flow: Flow, ctx: Context): Effect[] {
  const { errors, exits, start } = inspect(flow)
  if (errors.size || !start) throw new Error([...errors].join(' '))
  if (start.type === 'command' && start.data.input === 'required' && !ctx.text.trim()) {
    throw new Error('Enter a value for ' + (start.data.inputName || 'text') + '.')
  }
  const variables: Record<string, string> = {
    user: ctx.user,
    'user.name': ctx.userName ?? ctx.user,
    server: ctx.server,
    text: ctx.text,
    channel: ctx.channel,
    target: ctx.target ?? '',
    ['option.' + (start.data.inputName || 'text')]: ctx.text,
  }
  const render = (value: string) => value.replace(placeholder, (_, key: string) => variables[key])
  const effects: Effect[] = []
  let block = exits.get(start.id)!.then
  while (block) {
    const { data, type } = block
    const ports = exits.get(block.id)!
    if (type === 'condition') {
      const actual = variables[data.field].trim().toLowerCase()
      const expected = render(data.value ?? '')
        .trim()
        .toLowerCase()
      const result =
        data.operator === 'empty'
          ? !actual
          : data.operator === 'contains'
            ? actual.includes(expected)
            : actual === expected
      block = result ? ports.yes : ports.no
      continue
    }
    if (type === 'react') effects.push({ type, message: data.emoji })
    else if (type === 'send' || type === 'reply' || type === 'dm') {
      const message = render(data.message)
      if (!filled(message, 2000)) throw new Error('The resulting message must be 1–2,000 characters.')
      if (type === 'send') effects.push({ type, message, channel: data.channel })
      else if (type === 'reply') effects.push({ type, message, private: data.private === 'true' })
      else effects.push({ type, message })
    }
    block = ports.then
  }
  return effects
}
