import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { RedisClientType } from 'redis'
import { MessageFlags } from 'discord.js'
import type { Interaction } from './bot/core.ts'
import { directory, slashPath } from './directory.ts'
import { native, dispatch, switches } from './native.ts'
import { layout } from './command-layout.ts'

test('every listed command resolves to one registered route', () => {
  const plan = layout(native)
  assert.deepEqual(Object.keys(plan.labels).sort(), directory.map((e) => e.name).sort())
  for (const e of directory) {
    assert.equal(plan.labels[e.name], slashPath(e.name))
    const [root, sub] = plan.labels[e.name].slice(1).split(' ')
    assert.equal(plan.resolve(root, sub || null), e.name)
  }
})

test('offline and disabled command settings stop execution before the handler', async () => {
  const i = { guildId: '123', reply: (payload: unknown) => payload } as unknown as Interaction
  for (const [isReady, disabled] of [
    [false, []],
    [true, ['module:Play']],
    [true, ['flip']],
  ] as const) {
    const db = { isReady, sMembers: async () => disabled } as unknown as RedisClientType
    const reply = (await dispatch(i, 'flip', db)) as unknown as { content: string; flags: number }
    assert.match(reply.content, isReady ? /Disabled/ : /unavailable/)
    assert.equal(reply.flags, MessageFlags.Ephemeral)
    await assert.rejects(switches(db, '123').set('module:Controls', false), /Invalid setting/)
  }
})

test('land launches before deferring and falls back only on a rejected interaction', async (t) => {
  const original = process.env.DISCORD_ACTIVITY_ENABLED
  t.after(() => {
    if (original === undefined) delete process.env.DISCORD_ACTIVITY_ENABLED
    else process.env.DISCORD_ACTIVITY_ENABLED = original
  })
  delete process.env.DISCORD_ACTIVITY_ENABLED
  const calls: string[] = []
  let error: unknown
  const i = {
    guildId: '123',
    options: { getBoolean: () => false },
    launchActivity: async () => {
      calls.push('launch')
      if (error) throw error
    },
    deferReply: async () => calls.push('defer'),
    editReply: async ({ content }: { content: string }) => calls.push(content),
    reply: async () => calls.push('disabled'),
  } as unknown as Interaction
  await dispatch(i, 'land', null)
  assert.deepEqual(calls.splice(0), ['launch'])
  await dispatch(i, 'land', {
    isReady: true,
    sMembers: async () => ['land'],
  } as unknown as RedisClientType)
  assert.deepEqual(calls.splice(0), ['disabled'])
  error = { status: 403 }
  await dispatch(i, 'land', null)
  assert.deepEqual(calls.splice(0, 2), ['launch', 'defer'])
  assert.match(calls.shift()!, /\?land/)
  error = new Error('timeout')
  await assert.rejects(dispatch(i, 'land', null), /timeout/)
  assert.deepEqual(calls, ['launch'])
})
