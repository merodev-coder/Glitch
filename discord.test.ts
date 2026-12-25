import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ApplicationCommandType,
  Collection,
  MessageFlags,
  type CommandInteraction,
  type Guild,
  type User,
} from 'discord.js'
import { deliver, syncCommands } from './discord.ts'
import type { Flow } from './flow.ts'

const suggest: Flow = {
  id: 'suggest',
  name: 'Suggestions',
  enabled: true,
  nodes: [
    {
      id: 'a',
      x: 0,
      y: 0,
      type: 'command',
      data: {
        name: 'suggest',
        input: 'required',
        description: 'Suggest an idea',
        inputName: 'idea',
      },
    },
    { id: 'b', x: 0, y: 100, type: 'reply', data: { message: 'OK', private: 'true' } },
  ],
  edges: [{ id: 'a-b', source: 'a', target: 'b', port: 'then' }],
}

test('commands created by Glitch are tracked and unrelated commands are preserved', async () => {
  const managed = new Set(['old'])
  const deleted: string[] = []
  const command = (id: string) => ({
    id,
    type: ApplicationCommandType.ChatInput,
    name: id,
    delete() {
      deleted.push(id)
    },
  })
  const commands = new Collection(['old', 'other'].map((id) => [id, command(id)]))
  const create = test.mock.fn(() => ({ id: 'new' }))
  const guild = { commands: { fetch: () => commands, create } } as unknown as Guild
  await syncCommands(guild, [suggest], managed, () => {})
  assert.deepEqual(deleted, ['old'])
  assert.deepEqual([...managed], ['new'])
  assert.partialDeepStrictEqual(create.mock.calls[0].arguments as unknown, [
    {
      name: 'suggest',
      options: [{ name: 'idea', required: true }],
    },
  ])
})

test('a command owned by another integration cannot be overwritten', async () => {
  const cmd = { id: 'other', name: 'suggest', type: ApplicationCommandType.ChatInput }
  const guild = { commands: { fetch: () => new Collection([[cmd.id, cmd]]) } } as unknown as Guild
  await assert.rejects(
    syncCommands(guild, [suggest], new Set(), () => {}),
    /outside Glitch/,
  )
})

test('suggestion posts, reactions, and a private reply are delivered in order without pings', async () => {
  const calls: unknown[] = []
  const call = (arg: unknown) => calls.push(arg)
  const channel = {
    name: 'ideas',
    isSendable: () => true,
    isThread: () => false,
    send(payload: unknown) {
      call(payload)
      return { react: call }
    },
  }
  const guild = { channels: { cache: new Collection([['one', channel]]) } } as unknown as Guild
  const interaction = { deferReply: call, editReply: call } as unknown as CommandInteraction
  await deliver(
    guild,
    {} as User,
    [
      { type: 'send', channel: 'ideas', message: '@everyone' },
      { type: 'react', message: '👍' },
      { type: 'react', message: '👎' },
      { type: 'reply', message: 'Sent!', private: true },
    ],
    interaction,
  )
  assert.deepEqual(calls, [
    { flags: MessageFlags.Ephemeral },
    { content: '@everyone', allowedMentions: { parse: [] } },
    '👍',
    '👎',
    { content: 'Sent!', allowedMentions: { parse: [] } },
  ])
})

test('ambiguous or unknown channels never fall through to a different destination', async () => {
  const channel = { name: 'ideas', isSendable: () => true, isThread: () => false }
  const guild = {
    channels: {
      cache: new Collection([
        ['a', channel],
        ['b', channel],
      ]),
    },
  } as unknown as Guild
  for (const to of ['ideas', '12345678901234567']) {
    await assert.rejects(
      deliver(guild, {} as User, [{ type: 'send', channel: to, message: 'Hello' }]),
      /destination/,
    )
  }
})
