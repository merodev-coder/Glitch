import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ApplicationCommandOptionType as Option,
  ApplicationCommandType as Command,
  PermissionFlagsBits,
  type ChatInputApplicationCommandData,
} from 'discord.js'
import { layout } from './command-layout.ts'

const commands = (count: number): ChatInputApplicationCommandData[] =>
  Array.from({ length: count }, (_, i) => ({
    name: 'cmd' + i,
    type: Command.ChatInput,
    description: 'Run this feature',
  }))

test('one hundred direct commands coexist with user and message menu items', () => {
  const input = [
    ...commands(100),
    { name: 'cmd0', type: Command.User as const },
    { name: 'cmd1', type: Command.Message as const },
  ]
  const result = layout(input)
  assert.deepEqual(result.specs, input)
  assert.equal(result.labels.cmd0, '/cmd0')
  assert.equal(result.resolve('cmd99', null), 'cmd99')
})

test('large layouts preserve protected commands and resolve only valid subcommands', () => {
  const input = commands(150)
  input[149].defaultMemberPermissions = PermissionFlagsBits.BanMembers
  input[148].options = [{ name: 'create', type: Option.Subcommand, description: 'Create a poll' }]
  input[147].nsfw = true
  input[146].options = [
    { type: Option.Integer, name: 'count', description: 'Number of items', required: true },
  ]
  const copy = structuredClone(input)
  const result = layout(input)
  assert.deepEqual(input, copy)
  assert.equal(result.specs.length, 100)
  const groups = result.specs.filter((c) => c.name.startsWith('more'))
  assert.equal(groups.length, 3)
  for (const group of groups) {
    assert.ok('options' in group && group.options && group.options.length <= 25)
    assert.equal(result.resolve(group.name, null), '')
    assert.equal(result.resolve(group.name, 'cmd149'), '')
  }
  assert.equal(result.labels.cmd149, '/cmd149')
  assert.equal(result.labels.cmd148, '/cmd148')
  assert.equal(result.resolve('cmd148', 'create'), 'cmd148')
  assert.equal(result.labels.cmd147, '/cmd147')
  assert.match(result.labels.cmd146, /^\/more\d+ cmd146$/)
  assert.equal(result.resolve('cmd146', null), '')
  for (const spec of input) {
    const [root, sub] = result.labels[spec.name].slice(1).split(' ')
    assert.equal(result.resolve(root, sub ?? null), spec.name)
  }
})

test('existing roots and external commands keep their names and slots', () => {
  const input = commands(99)
  input[0].name = 'more1'
  const result = layout(input, ['more2', 'external'])
  assert.equal(result.specs.length, 98)
  assert.equal(result.labels.cmd98, '/more3 cmd98')
  assert.equal(result.labels.cmd97, '/more3 cmd97')
  assert.equal(result.labels.cmd96, '/cmd96')
  assert.equal(result.resolve('external', null), '')
  assert.throws(() => layout(input, ['more1']), /Conflicting/)
  assert.throws(() => layout([...input, input[0]]), /Conflicting/)
})

test('long option text splits roots before reaching the Discord character budget', () => {
  const input = commands(120)
  for (const spec of input) {
    spec.options = Array.from({ length: 10 }, (_, i) => ({
      name: 'option' + i,
      description: 'x'.repeat(100),
      type: Option.String,
    }))
  }
  const result = layout(input)
  assert.equal(result.specs.length, 100)
  const groups = result.specs.filter((c) => c.name.startsWith('more'))
  assert.equal(groups.length, 4)
  for (const group of groups) assert.ok('options' in group && group.options && group.options.length <= 7)
})

test('unpackable sets fail before the caller can mutate Discord registrations', () => {
  const protectedOnly = commands(101).map((c) => ({ ...c, defaultMemberPermissions: 0n }))
  assert.throws(() => layout(protectedOnly), /Too many top-level/)
})
