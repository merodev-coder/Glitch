export type Kind =
  | 'command'
  | 'join'
  | 'boost'
  | 'leave'
  | 'userMenu'
  | 'messageMenu'
  | 'send'
  | 'reply'
  | 'react'
  | 'condition'
  | 'dm'
  | 'role'
export type Block = { id: string; type: Kind; x: number; y: number; data: Record<string, string> }
export type Link = { id: string; source: string; target: string; port: 'then' | 'yes' | 'no' | 'fail' }
export type Flow = { id: string; name: string; enabled: boolean; nodes: Block[]; edges: Link[] }
export type Context = {
  user: string
  server: string
  text: string
  channel: string
  userName?: string
  target?: string
  options?: Record<string, string>
}
type Input = { name: string; description: string; required: boolean }
export type Effect = {
  type: 'send' | 'reply' | 'react' | 'dm' | 'role'
  message: string
  channel?: string
  private?: boolean
  reason?: string
}

const triggers = new Set<Kind>(['command', 'join', 'boost', 'leave', 'userMenu', 'messageMenu'])
const recoverable = new Set<Kind>(['send', 'react', 'dm', 'role'])
const actions = new Set<Kind>([...recoverable, 'reply', 'condition'])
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

function parseInputs(raw?: string): Input[] | null {
  if (raw === undefined) return []
  try {
    const values: unknown = JSON.parse(raw)
    if (!Array.isArray(values)) return null
    const result: Input[] = []
    for (const value of values) {
      if (!record(value)) return null
      const { name, description, required } = value
      if (typeof name !== 'string' || typeof description !== 'string' || typeof required !== 'boolean')
        return null
      result.push({ name, description, required })
    }
    return result
  } catch {
    return null
  }
}

export function extraInputs(block: Block): Input[] {
  return parseInputs(block.data.extraInputs) ?? []
}

function checkInputs(trigger: Block, errors: Set<string>) {
  const variables = new Set<string>()
  const extras = parseInputs(trigger.data.extraInputs)
  if (!extras) errors.add('Invalid extra input settings.')
  const hasText = trigger.type === 'command' && ['required', 'optional'].includes(trigger.data.input)
  if (!hasText) {
    if (extras?.length) errors.add('Enable the primary command input before adding extra inputs.')
    return variables
  }
  variables.add('text')
  variables.add('option.' + (trigger.data.inputName || 'text'))
  if (!extras) return variables
  if (extras.length > 9) {
    errors.add('Use up to 10 command inputs in total.')
    return variables
  }
  for (const input of extras) {
    if (!namePattern.test(input.name))
      errors.add('Use 1–32 lowercase letters, digits, underscores or dashes for each extra input name.')
    if (!filled(input.description, 100)) errors.add('Describe each extra input in 1–100 characters.')
    const key = 'option.' + input.name
    if (variables.has(key)) errors.add('Give each command input a unique name.')
    variables.add(key)
  }
  return variables
}

function checkFields(block: Block, trigger: Block, errors: Set<string>, inputVariables: Set<string>) {
  const { type, data } = block
  const currentMember = trigger.type === 'join' || trigger.type === 'boost'
  const event = currentMember || trigger.type === 'leave'
  const hasText = inputVariables.has('text')
  const menu = trigger.type === 'userMenu' || trigger.type === 'messageMenu'

  function checkVariables(value: string) {
    for (const [, key] of value.matchAll(placeholder)) {
      if (['user', 'user.name', 'server'].includes(key)) continue
      if (key === 'target' && menu) continue
      if (key === 'channel' && !event) continue
      if (inputVariables.has(key)) continue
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
  if (type === 'role') {
    if (!currentMember) errors.add('Assign roles only when a member joins or boosts the server.')
    if (!/^\d{17,20}$/.test(data.role ?? '')) errors.add('Choose a role or enter its 17–20 digit ID.')
    if (data.reason?.length > 256) errors.add('Use up to 256 characters for the role assignment reason.')
  }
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
    const allowed =
      source.type === 'condition'
        ? edge.port === 'yes' || edge.port === 'no'
        : edge.port === 'then' || (edge.port === 'fail' && recoverable.has(source.type))
    if (!allowed) return fail('Invalid output for this block.')
    if (ports[edge.port]) return fail('Each output can connect to just one block.')
    ports[edge.port] = target
  }
  if (!exits.get(start.id)!.then) errors.add('Connect your trigger to an action.')
  const inputVariables = checkInputs(start, errors)
  for (const block of nodes.values()) {
    checkFields(block, start, errors, inputVariables)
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
    // Reactions target the last successful channel post, even along a fallback.
    for (const [port, child] of Object.entries(exits.get(id)!))
      visit(child, sent || (type === 'send' && port !== 'fail'), replied || type === 'reply')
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

// Only actions count toward an effect index. A failed action stays in the trace,
// so a delivery adapter can resume at the next index without replaying it.
export function run(flow: Flow, ctx: Context, failures = new Set<number>()): Effect[] {
  return plan(flow, ctx, failures).effects
}

export function canRecover(
  flow: Flow,
  ctx: Context,
  index: number,
  failures = new Set<number>(),
): boolean {
  if (!Number.isInteger(index) || index < 0) return false
  return plan(flow, ctx, failures, index).hasFallback
}

// Compile only the chosen path. Substitutions are literal, single-pass and never executed.
function plan(flow: Flow, ctx: Context, failures: Set<number>, stopAt?: number) {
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
  for (const { name, required } of extraInputs(start)) {
    const value = ctx.options && Object.hasOwn(ctx.options, name) ? ctx.options[name] : ''
    if (typeof value !== 'string' || (required && !value.trim()))
      throw new Error('Enter a value for ' + name + '.')
    variables['option.' + name] = value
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
    const index = effects.length
    if (index === stopAt) return { effects, hasFallback: !!ports.fail }
    if (type === 'react') effects.push({ type, message: data.emoji })
    else if (type === 'role') {
      effects.push({ type, message: data.role, ...(data.reason ? { reason: data.reason } : {}) })
    } else if (type === 'send' || type === 'reply' || type === 'dm') {
      const message = render(data.message)
      if (!filled(message, 2000)) throw new Error('The resulting message must be 1–2,000 characters.')
      if (type === 'send') effects.push({ type, message, channel: data.channel })
      else if (type === 'reply') effects.push({ type, message, private: data.private === 'true' })
      else effects.push({ type, message })
    }
    block = failures.has(index) ? ports.fail : ports.then
  }
  return { effects, hasFallback: false }
}
