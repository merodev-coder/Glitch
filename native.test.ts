import { launch, playId } from './land-invite.ts'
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

test('both invitations are public and the Play button launches privately for each click', async (t) => {
  const original = process.env.DISCORD_ACTIVITY_ENABLED
  t.after(() => {
    if (original === undefined) delete process.env.DISCORD_ACTIVITY_ENABLED
    else process.env.DISCORD_ACTIVITY_ENABLED = original
  })
  delete process.env.DISCORD_ACTIVITY_ENABLED
  for (const name of ['land', 'line']) {
    const i = {
      guildId: '123',
      client: {},
      options: { getBoolean: () => false },
      reply: (payload: unknown) => payload,
    } as unknown as Interaction
    const result = (await dispatch(i, name, null)) as any
    assert.equal(result.flags, undefined)
    assert.equal(result.components[0].components[0].custom_id, playId)
    assert.equal(result.components[0].components[0].label, 'Play')
    const denied = (await dispatch(i, name, {
      isReady: true,
      sMembers: async () => ['land'],
    } as unknown as RedisClientType)) as any
    assert.equal(denied.flags, MessageFlags.Ephemeral)
  }
  let attempts = 0
  const button = {
    launchActivity: async () => {
      if (++attempts === 3) throw { status: 403 }
    },
    reply: (p: unknown) => p,
  } as unknown as Parameters<typeof launch>[0]
  await launch(button)
  await launch(button)
  const fallback = (await launch(button)) as any
  assert.equal(attempts, 3)
  assert.equal(fallback.flags, MessageFlags.Ephemeral)
})
