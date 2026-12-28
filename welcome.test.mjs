import { test } from 'node:test'
import assert from 'node:assert/strict'
import { greet, hq, channelMatches } from './bot/welcome.ts'
import { templates } from './templates.ts'

test('HQ welcomes only a joining human and permits exactly that one mention', async () => {
  const sent = []
  const room = {
    name: '👋・welcome',
    isSendable: () => true,
    isThread: () => false,
    send: (p) => sent.push(p),
  }
  const cache = new Map([['1586896307249750129', room]])
  const person = {
    guild: { id: hq, channels: { cache } },
    user: { bot: false },
    displayName: '@everyone',
    id: '123456789012345678',
  }
  await greet(person, [], () => true)
  assert.deepEqual(sent[0].allowedMentions, { parse: [], users: [person.id] })
  assert.ok(sent[0].content.includes('<@' + person.id + '>'))
  assert.ok(!sent[0].content.includes('@everyone'))
  await greet(person, [{ ...templates.find((t) => t.id === 'welcome'), enabled: true }], () => true)
  await greet(person, [], () => false)
  await greet({ ...person, user: { bot: true } }, [], () => true)
  assert.equal(sent.length, 1)
  assert.equal(channelMatches(hq, '💡・suggestions', 'suggestions'), true)
  assert.equal(channelMatches('elsewhere', '💡・suggestions', 'suggestions'), false)
})
