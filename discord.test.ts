import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, rmdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  ApplicationCommandType,
  Collection,
  MessageFlags,
  type CommandInteraction,
  type Guild,
  type User,
} from 'discord.js'
import { commandRegistry, deliver, readInputs, syncCommands } from './discord.ts'
import { run, type Flow } from './flow.ts'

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

test('required inputs register first while Discord values bind by name, including omitted fields', async () => {
  const flow = structuredClone(suggest)
  const trigger = flow.nodes[0]
  trigger.data.input = 'optional'
  trigger.data.extraInputs = JSON.stringify([
    { name: 'notes', description: 'Extra information', required: false },
    { name: 'topic', description: 'Choose a subject', required: true },
    { name: 'reason', description: 'Why this matters', required: true },
  ])
  flow.nodes[1].data.message = '{option.topic} / {option.reason} / {text} / {option.notes}'
  const create = test.mock.fn(() => ({ id: 'new' }))
  const guild = { commands: { fetch: () => new Collection(), create } } as unknown as Guild
  await syncCommands(guild, [flow], new Set(), () => {})
  assert.partialDeepStrictEqual(create.mock.calls[0].arguments as unknown, [
    {
      options: [
        { name: 'topic', required: true, description: 'Choose a subject' },
        { name: 'reason', required: true },
        { name: 'idea', required: false },
        { name: 'notes', required: false },
      ],
    },
  ])
  const values = new Map([
    ['reason', 'Meet people'],
    ['idea', 'Chess'],
    ['topic', 'Games'],
  ])
  const inputs = readInputs(trigger, (name) => values.get(name) ?? null)
  assert.deepEqual(inputs, {
    text: 'Chess',
    options: { topic: 'Games', reason: 'Meet people', notes: '' },
  })
  const effects = run(flow, { user: 'Ada', server: 'Studio', channel: 'general', ...inputs })
  assert.equal(effects[0].message, 'Games / Meet people / Chess / ')
})

test('command ownership follows GLITCH_DATA, persists per server and rejects a damaged registry', (t) => {
  const original = process.env.GLITCH_DATA
  const dir = mkdtempSync(join(tmpdir(), 'glitch-registry-'))
  const file = join(dir, 'commands-app-server.json')
  t.after(() => {
    if (original === undefined) delete process.env.GLITCH_DATA
    else process.env.GLITCH_DATA = original
    rmSync(file, { force: true })
    rmSync(file + '.tmp', { force: true })
    rmdirSync(dir)
  })
  process.env.GLITCH_DATA = dir
  const registry = commandRegistry('app', 'server')
  registry.managed.add('123456789012345678')
  registry.persist()
  assert.deepEqual(commandRegistry('app', 'server').managed, registry.managed)
  assert.equal(commandRegistry('app', 'another').managed.size, 0)
  writeFileSync(file, '{"wrong":"format"}')
  assert.throws(() => commandRegistry('app', 'server'), /Invalid command registry/)
})

test('a retry after partial registration edits only changed commands and creates no duplicates', async () => {
  const second = structuredClone(suggest)
  second.id = 'feedback'
  second.nodes[0].data.name = 'feedback'
  const update = test.mock.fn()
  const created = {
    id: 'one',
    name: 'suggest',
    type: ApplicationCommandType.ChatInput,
    equals: () => true,
    edit: update,
  }
  const existing = new Collection<string, typeof created>()
  const create = test.mock.fn((spec: { name: string }) => {
    if (spec.name === 'suggest') {
      existing.set('one', created)
      return created
    }
    throw new Error('Interrupted')
  })
  const guild = { commands: { fetch: () => existing.clone(), create } } as unknown as Guild
  const owned = new Set(['missing'])
  let snapshot: string[] = []
  const save = () => {
    snapshot = [...owned]
  }
  await assert.rejects(syncCommands(guild, [suggest, second], owned, save), /Interrupted/)
  assert.deepEqual(snapshot, ['one'])
  const edited = test.mock.fn()
  existing.set('two', { ...created, name: 'feedback', id: 'two', equals: () => false, edit: edited })
  // A command created elsewhere in the meantime must not be adopted.
  await assert.rejects(syncCommands(guild, [suggest, second], owned, save), /outside Glitch/)
  assert.equal(edited.mock.callCount(), 0)
  existing.delete('two')
  await syncCommands(guild, [suggest], owned, save)
  assert.equal(update.mock.callCount(), 0)
  created.equals = () => false
  await syncCommands(guild, [suggest], owned, save)
  assert.equal(update.mock.callCount(), 1)
  assert.equal(create.mock.callCount(), 2)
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
