import test from 'node:test'
import assert from 'node:assert/strict'
import { extraInputs, run, validate, type Flow } from './flow.ts'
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
