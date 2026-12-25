import test from 'node:test'
import assert from 'node:assert/strict'
import { canRecover, extraInputs, run, validate, type Flow } from './flow.ts'
import { templates } from './templates.ts'

const ctx = {
  user: '<@12>',
  userName: 'Ada',
  server: 'Studio',
  text: 'Weekly games',
  channel: '#general',
  target: '<@23>',
}
const copy = (id: string) => structuredClone(templates.find((t) => t.id === id)!)

test('every starter graph is disabled, uniquely named and runnable without mutation', () => {
  const before = structuredClone(templates)
  assert.equal(new Set(templates.map((t) => t.id)).size, templates.length)
  assert.equal(new Set(templates.map((t) => t.name)).size, templates.length)
  for (const flow of templates) {
    assert.equal(flow.enabled, false)
    assert.deepEqual(validate(flow), [])
    assert.ok(run(flow, ctx).length)
  }
  assert.deepEqual(templates, before)
})

test('suggestions post once, attach votes, then reply privately', () => {
  const flow = copy('suggest')
  flow.nodes.reverse()
  flow.edges.reverse()
  assert.deepEqual(run(flow, ctx), [
    { type: 'send', channel: 'suggestions', message: '💡 **New suggestion from <@12>**\nWeekly games' },
    { type: 'react', message: '👍' },
    { type: 'react', message: '👎' },
    {
      type: 'reply',
      message: 'Your suggestion was sent to #suggestions. Thanks for sharing!',
      private: true,
    },
  ])
})

test('input is substituted once, literally, with no evaluation', () => {
  const text = '{user} $& {option.suggestion} **$1**'
  const flow = copy('suggest')
  flow.nodes[1].data.message = '{user.name}: {text} / {option.suggestion}'
  assert.equal(run(flow, { ...ctx, text })[0].message, 'Ada: ' + text + ' / ' + text)
  flow.nodes[1].data.message = '{option.unknown}'
  assert.throws(() => run(flow, ctx), /unavailable/)
})

const day = { name: 'day', description: 'Preferred day', required: true }

test('additional text inputs are independent of the primary input and rendered once', () => {
  const flow = copy('suggest')
  const trigger = flow.nodes[0]
  const options = [day, { name: 'time', description: 'Preferred time', required: false }]
  assert.deepEqual(extraInputs(trigger), [])
  trigger.data.extraInputs = JSON.stringify(options)
  assert.deepEqual(extraInputs(trigger), options)
  flow.nodes[1].data.message = '{text} / {option.suggestion}: {option.day} ({option.time})'
  assert.deepEqual(validate(flow), [])
  assert.throws(() => run(flow, ctx), /day/)
  assert.throws(() => run(flow, { ...ctx, options: { day: '   ' } }), /day/)
  assert.equal(
    run(flow, { ...ctx, options: { day: 'Friday' } })[0].message,
    'Weekly games / Weekly games: Friday ()',
  )
  assert.equal(
    run(flow, { ...ctx, options: { day: 'Friday', time: '{user}', suggestion: 'ignored' } })[0].message,
    'Weekly games / Weekly games: Friday ({user})',
  )
})

test('extra inputs support condition comparisons and required extras with optional primary', () => {
  const flow = copy('faq')
  flow.nodes[0].data.input = 'optional'
  flow.nodes[0].data.extraInputs = JSON.stringify([day])
  flow.nodes[1].data.value = '{option.day}'
  const context = { ...ctx, options: { day: 'Monday' } }
  assert.equal(run(flow, { ...context, text: 'Next Monday' })[0].message, flow.nodes[2].data.message)
  assert.equal(run(flow, { ...context, text: '' })[0].message, flow.nodes[3].data.message)
})

test('reject malformed extra settings, missing primary, duplicates and more than ten inputs', () => {
  const flow = copy('suggest')
  const trigger = flow.nodes[0]
  for (const raw of [
    'oops',
    'null',
    '{}',
    '[null]',
    '[{}]',
    JSON.stringify([{ ...day, required: 'yes' }]),
  ]) {
    trigger.data.extraInputs = raw
    assert.deepEqual(extraInputs(trigger), [])
    assert.match(validate(flow).join(), /Invalid extra/)
  }
  for (const input of [
    { ...day, name: 'Bad name' },
    { ...day, description: ' ' },
    { ...day, description: 'a'.repeat(101) },
  ]) {
    trigger.data.extraInputs = JSON.stringify([input])
    assert.ok(validate(flow).length)
  }
  trigger.data.extraInputs = JSON.stringify([{ ...day, name: 'suggestion' }])
  assert.match(validate(flow).join(), /unique/)
  trigger.data.extraInputs = JSON.stringify([day, day])
  assert.match(validate(flow).join(), /unique/)
  const options = Array.from({ length: 9 }, (_, i) => ({ ...day, name: 'day' + i }))
  trigger.data.extraInputs = JSON.stringify(options)
  assert.deepEqual(validate(flow), [])
  trigger.data.extraInputs = JSON.stringify([...options, day])
  assert.match(validate(flow).join(), /10 command inputs/)
  trigger.data.extraInputs = JSON.stringify([day])
  trigger.data.input = 'none'
  assert.match(validate(flow).join(), /primary/)
  trigger.data.input = 'optional'
  delete trigger.data.inputName
  trigger.data.extraInputs = JSON.stringify([{ ...day, name: 'text' }])
  assert.match(validate(flow).join(), /unique/)
})

test('condition operators choose exactly one path', () => {
  const flow = copy('faq')
  const check = flow.nodes[1].data
  const yes = flow.nodes[2].data.message
  const no = flow.nodes[3].data.message
  assert.equal(run(flow, ctx)[0].message, yes)
  check.operator = 'equals'
  assert.equal(run(flow, ctx)[0].message, no)
  check.value = ' WEEKLY GAMES '
  assert.equal(run(flow, ctx)[0].message, yes)
  flow.nodes[0].data.input = 'optional'
  check.operator = 'empty'
  assert.equal(run(flow, { ...ctx, text: '' })[0].message, yes)
  assert.equal(run(flow, ctx)[0].message, no)
})

test('merged paths are checked for earlier sends and duplicate replies', () => {
  const flow = copy('faq')
  flow.nodes[2].type = 'send'
  flow.nodes[2].data.channel = 'current'
  const react = copy('suggest').nodes[2]
  flow.nodes.push({ ...react, id: 'merged' })
  for (const source of ['n2', 'n3'])
    flow.edges.push({ id: 'to-' + source, source, target: 'merged', port: 'then' })
  assert.match(validate(flow).join(), /before adding a reaction/)
  flow.nodes[4] = { ...flow.nodes[3], id: 'merged' }
  assert.match(validate(flow).join(), /only one reply/)
  flow.nodes[3] = { ...flow.nodes[2], id: 'n3' }
  assert.deepEqual(validate(flow), [])
  assert.equal(run(flow, ctx).length, 2)
})

test('reject malformed JSON shapes, invalid IDs, incomplete branches, loops and unrelated blocks', () => {
  const flow = copy('faq')
  const [first, second] = flow.edges
  const malformed: unknown[] = [
    null,
    {},
    { ...flow, nodes: [null] },
    { ...flow, edges: [null] },
    { ...flow, nodes: [{ ...flow.nodes[0], data: { name: { trim: 'x' } } }] },
    { ...flow, edges: [first, second] },
    { ...flow, edges: [...flow.edges, { ...first, source: 'n3', target: 'n1', id: 'loop' }] },
    { ...flow, edges: [...flow.edges, { ...first, id: 'double' }] },
    { ...flow, edges: [{ ...first, port: '__proto__' }] },
    { ...flow, nodes: [...flow.nodes, { ...flow.nodes[0], id: 'another' }] },
    { ...flow, nodes: [...flow.nodes, { ...flow.nodes[2], id: 'unused' }] },
    { ...flow, nodes: [...flow.nodes, flow.nodes[1]] },
  ]
  for (const raw of malformed) {
    assert.ok(validate(raw as Flow).length)
    assert.throws(() => run(raw as Flow, ctx))
  }
})

test('message length limits apply after substitution and required text cannot be omitted', () => {
  assert.throws(() => run(copy('suggest'), { ...ctx, text: ' ' }), /suggestion/)
  assert.throws(() => run(copy('suggest'), { ...ctx, text: 'a'.repeat(2000) }), /2,000/)
})

test('join and leave workflows require explicit channels and cannot reply to an interaction', () => {
  const welcome = copy('welcome')
  assert.equal(run(welcome, ctx)[0].channel, 'welcome')
  welcome.nodes[1].data.channel = 'current'
  assert.match(validate(welcome).join(), /specific channel/)
  welcome.nodes[1] = copy('rules').nodes[1]
  assert.match(validate(welcome).join(), /cannot use Reply/)
  assert.equal(run(copy('goodbye'), ctx)[0].message, 'Ada left Studio.')
})

test('context menu actions use the selected target', () => {
  assert.equal(run(copy('greet'), ctx)[0].message, 'Hey <@23>, <@12> sends a wave! 👋')
  const bookmark = run(copy('bookmark'), { ...ctx, target: 'message link' })
  assert.equal(bookmark[0].type, 'dm')
  assert.ok(bookmark[0].message.endsWith('message link'))
})

test('boost events can post thanks, with the same channel restrictions as joins', () => {
  const boost = copy('boost')
  assert.deepEqual(run(boost, ctx), [
    { type: 'send', channel: 'general', message: '🚀 Thanks for boosting **Studio**, <@12>!' },
    { type: 'react', message: '💜' },
  ])
  boost.nodes[1].data.channel = 'current'
  assert.match(validate(boost).join(), /specific channel/)
  boost.nodes[1] = copy('rules').nodes[1]
  assert.match(validate(boost).join(), /cannot use Reply/)
})

test('only join and boost events can grant a fixed role ID with a bounded reason', () => {
  const flow = copy('welcome')
  const role = '123456789012345678'
  flow.nodes[1] = { ...flow.nodes[1], type: 'role', data: { role } }
  assert.deepEqual(run(flow, ctx), [{ type: 'role', message: role }])
  flow.nodes[0].type = 'boost'
  const reason = 'New server boost'
  flow.nodes[1].data.reason = reason
  assert.deepEqual(run(flow, ctx), [{ type: 'role', message: role, reason }])
  flow.nodes[1].data.reason = 'x'.repeat(257)
  assert.match(validate(flow).join(), /256/)
  for (const bad of ['', '{user}', '1'.repeat(16), '1'.repeat(21), '12345678901234567x']) {
    flow.nodes[1].data = { role: bad }
    assert.match(validate(flow).join(), /role or enter/)
  }
  flow.nodes[1].data = { role }
  for (const id of ['goodbye', 'rules', 'bookmark', 'greet']) {
    flow.nodes[0] = copy(id).nodes[0]
    assert.match(validate(flow).join(), /Assign roles only/)
  }
})

test('failed actions keep their index, switch branches and stop if no fallback is connected', () => {
  const flow = copy('welcome')
  flow.nodes.push(
    { id: 'after', type: 'react', data: { emoji: '👋' }, x: 0, y: 312 },
    { id: 'direct', type: 'dm', data: { message: 'Welcome, {user.name}!' }, x: 270, y: 312 },
    { id: 'member', type: 'role', data: { role: '123456789012345678' }, x: 270, y: 468 },
    { id: 'log', type: 'send', data: { channel: 'logs', message: 'Check permissions' }, x: 270, y: 624 },
  )
  flow.edges.push(
    { id: 'e1', source: 'n1', target: 'after', port: 'then' },
    { id: 'e2', source: 'n1', target: 'direct', port: 'fail' },
    { id: 'e3', source: 'direct', target: 'member', port: 'fail' },
    { id: 'e4', source: 'member', target: 'log', port: 'fail' },
  )
  assert.deepEqual(validate(flow), [])
  const types = (...indices: number[]) => run(flow, ctx, new Set(indices)).map((e) => e.type)
  assert.deepEqual(types(), ['send', 'react'])
  assert.deepEqual(types(0), ['send', 'dm'])
  assert.deepEqual(types(0, 1), ['send', 'dm', 'role'])
  assert.deepEqual(types(0, 1, 2), ['send', 'dm', 'role', 'send'])
  assert.equal(canRecover(flow, ctx, 0), true)
  assert.equal(canRecover(flow, ctx, 1), false)
  assert.equal(canRecover(flow, ctx, 1, new Set([0])), true)
  assert.equal(canRecover(flow, ctx, 2, new Set([0, 1, 2])), true)
  assert.equal(canRecover(flow, ctx, 4), false)
  assert.equal(run(copy('suggest'), ctx, new Set([0])).length, 1)
  flow.edges.push({ id: 'reactionFail', source: 'after', target: 'log', port: 'fail' })
  assert.deepEqual(types(1), ['send', 'react', 'send'])
})

test('fail links obey the same cycle, send and duplicate port rules as normal paths', () => {
  const flow = copy('suggest')
  const fallback = { id: 'fallback', source: 'n1', target: 'n2', port: 'fail' as const }
  flow.edges.push(fallback)
  assert.match(validate(flow).join(), /before adding a reaction/)
  fallback.target = 'n4'
  assert.deepEqual(validate(flow), [])
  flow.edges.push({ ...fallback, id: 'duplicate' })
  assert.match(validate(flow).join(), /one block/)
  flow.edges.pop()
  fallback.source = 'n2'
  fallback.target = 'n1'
  assert.match(validate(flow).join(), /loop/)
  for (const source of ['n0', 'n4']) {
    fallback.source = source
    assert.match(validate(flow).join(), /Invalid output/)
  }
})
