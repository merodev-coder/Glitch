import { playId, velvetId, launch } from './land-invite.ts'
import { usageGuard } from './usage.ts'
import { enterId, raffle, keyFor } from './bot/giveaway.ts'
import { Feedback } from './bot/core.ts'
import { isDisabled } from './directory.ts'
import { channelMatches, greet } from './bot/welcome.ts'
import { createHash } from 'node:crypto'
import { native, dispatch, switches } from './native.ts'
import { layout } from './command-layout.ts'
import { economy } from './progression/index.ts'
import type { RedisClientType } from 'redis'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  ApplicationCommandOptionType,
  ApplicationCommandType,
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  OAuth2Scopes,
  Partials,
  PermissionFlagsBits,
  type ApplicationCommandData,
  type CommandInteraction,
  type Guild,
  type GuildMember,
  type Message,
  type PartialGuildMember,
  type Role,
  type User,
} from 'discord.js'
import { canRecover, extraInputs, run, validate, type Block, type Context, type Flow } from './flow.ts'

function commandFor(block: Block): ApplicationCommandData | undefined {
  const { type, data } = block
  const name = data.name
  if (type === 'userMenu') return { type: ApplicationCommandType.User, name }
  if (type === 'messageMenu') return { type: ApplicationCommandType.Message, name }
  if (type !== 'command') return
  const inputs = [...extraInputs(block)]
  if (data.input === 'optional' || data.input === 'required') {
    inputs.unshift({
      name: data.inputName || 'text',
      description: data.inputDescription || 'Your message',
      required: data.input === 'required',
    })
  }
  // Put required arguments first for Discord, preserving builder order within each group.
  inputs.sort((a, b) => Number(b.required) - Number(a.required))
  return {
    type: ApplicationCommandType.ChatInput,
    name,
    description: data.description,
    options: inputs.map(({ name, description, required }) => ({
      type: ApplicationCommandOptionType.String,
      name,
      description,
      required,
    })),
  }
}

export function readInputs(trigger: Block, getString: (name: string) => string | null) {
  return {
    text: trigger.data.input === 'none' ? '' : (getString(trigger.data.inputName || 'text') ?? ''),
    options: Object.fromEntries(extraInputs(trigger).map(({ name }) => [name, getString(name) ?? ''])),
  }
}

const commandKey = (type: number, name: string) => `${type}:${name}`
class CommandConflict extends Error {}

function validatedIds(ids: unknown) {
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && /^\d{17,20}$/.test(id))) {
    throw new CommandConflict('Invalid command registry. Restore a backup before syncing.')
  }
  return new Set<string>(ids)
}

// The initial workstation registered 74 commands before Redis was enabled.
// Pin their complete ID set so a fresh host cannot adopt a lookalike by name.
export function originalCommands(ids: string[]) {
  return (
    ids.length === 74 &&
    createHash('sha256')
      .update([...ids].sort().join(','))
      .digest('hex') === '747ea2a76121ae999eb9a6746e2efca3483096bf074b30687f94c79b5d196f94'
  )
}

export async function cloudRegistry(
  db: Pick<RedisClientType, 'get' | 'set'>,
  application: string,
  guild: string,
  seed = process.env.GLITCH_COMMAND_IDS,
) {
  const key = `glitch:${guild}:commands:${application}`
  let saved = await db.get(key)
  let ids: unknown
  try {
    ids = JSON.parse(saved ?? (seed?.trim() || '[]'))
  } catch {
    throw new CommandConflict('Check the command registry in Redis or GLITCH_COMMAND_IDS.')
  }
  const managed = validatedIds(ids)
  async function persist() {
    const next = JSON.stringify([...managed])
    if (next === saved) return
    await db.set(key, next)
    saved = next
  }
  return { managed, persist, canRestore: saved == null && !seed?.trim() }
}

export function commandRegistry(application: string, guild: string) {
  const dir = process.env.GLITCH_DATA || 'data'
  const file = join(dir, `commands-${application}-${guild}.json`)
  mkdirSync(dir, { recursive: true })
  let ids: unknown = []
  if (existsSync(file)) {
    try {
      ids = JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      throw new CommandConflict(
        'Cannot read the command registry. Check the data folder or restore a backup.',
      )
    }
  }
  const managed = validatedIds(ids)
  function persist() {
    writeFileSync(file + '.tmp', JSON.stringify([...managed]), { mode: 0o600 })
    renameSync(file + '.tmp', file)
  }
  return { managed, persist }
}

// Discord's create endpoint upserts by name. Check ownership before creating
// and never use a bulk replace, which would delete unrelated commands.
export async function syncCommands(
  guild: Guild,
  flows: Flow[],
  managed: Set<string>,
  persist: () => void,
  builtins: ApplicationCommandData[] = [],
  canRestore = false,
) {
  const existing = await guild.commands.fetch()
  if (canRestore && !managed.size && originalCommands([...existing.keys()])) {
    const original = layout(builtins).specs
    if (
      existing.every((cmd) => original.some((spec) => cmd.type === spec.type && cmd.name === spec.name))
    ) {
      for (const id of existing.keys()) managed.add(id)
    }
  }
  const desired = new Map<string, ApplicationCommandData>()
  for (const flow of flows) {
    if (!flow.enabled) continue
    if (validate(flow).length) throw new Error('Invalid enabled workflow')
    for (const block of flow.nodes) {
      const spec = commandFor(block)
      if (!spec) continue
      const key = commandKey(spec.type!, spec.name)
      if (desired.has(key)) throw new CommandConflict(`Duplicate command “${spec.name}”.`)
      desired.set(key, spec)
    }
  }
  const unmanaged = [...existing.values()]
    .filter((cmd) => !managed.has(cmd.id) && cmd.type === ApplicationCommandType.ChatInput)
    .map((cmd) => cmd.name)
  // Keep server-defined names directly accessible before grouping utility commands.
  const all = [...desired.values(), ...builtins]
  if (all.some((s) => s.type === ApplicationCommandType.ChatInput && unmanaged.includes(s.name)))
    throw new CommandConflict('A command already exists outside Glitch.')
  const plan = layout(all, unmanaged)
  desired.clear()
  for (const spec of plan.specs) desired.set(commandKey(spec.type!, spec.name), spec)
  for (const cmd of existing.values()) {
    if (!managed.has(cmd.id) && desired.has(commandKey(cmd.type, cmd.name))) {
      throw new CommandConflict(`“${cmd.name}” already exists outside Glitch. Choose a different name.`)
    }
  }
  for (const id of managed) if (!existing.has(id)) managed.delete(id)
  await persist()
  // Retire disabled commands before adding replacements, even at the guild limit.
  for (const cmd of existing.values()) {
    if (managed.has(cmd.id) && !desired.has(commandKey(cmd.type, cmd.name))) {
      await cmd.delete()
      managed.delete(cmd.id)
      await persist()
    }
  }
  for (const [key, spec] of desired) {
    const current = existing.find((cmd) => commandKey(cmd.type, cmd.name) === key)
    if (current) {
      if (!current.equals(spec, true)) await current.edit(spec)
    } else {
      const created = await guild.commands.create(spec)
      managed.add(created.id)
      await persist()
    }
  }
  return plan
}

function destination(guild: Guild, channel?: string, current?: string) {
  if (!channel) return
  const channels = guild.channels.cache
  if (channel === 'current') return current && channels.get(current)
  if (/^\d{17,20}$/.test(channel)) return channels.get(channel)
  const matches = channels.filter(
    (c) => channelMatches(guild.id, c.name, channel) && !c.isThread() && c.isSendable(),
  )
  return matches.size === 1 ? matches.first() : undefined
}

// Opt in to ordinary community permissions only. Unknown future flags are denied.
const p = PermissionFlagsBits
const memberPermissions =
  p.ViewChannel |
  p.ReadMessageHistory |
  p.SendMessages |
  p.AddReactions |
  p.EmbedLinks |
  p.AttachFiles |
  p.UseApplicationCommands |
  p.UseExternalEmojis |
  p.UseExternalStickers |
  p.Connect |
  p.Speak |
  p.Stream |
  p.UseVAD |
  p.ChangeNickname |
  p.SendMessagesInThreads

function approved(id: string) {
  return /^\d{17,20}$/.test(id) && process.env.GLITCH_ROLE_IDS?.split(',').some((s) => s.trim() === id)
}

export function grantable(role: Role) {
  const guild = role.guild
  if (!approved(role.id) || role.id === guild.id || role.managed || !guild.members.me || !role.editable)
    return false
  if (role.permissions.bitfield & ~memberPermissions) return false
  return !guild.channels.cache.some((channel) => {
    if (channel.isThread()) return false
    const overwrite = channel.permissionOverwrites.cache.get(role.id)
    return !!overwrite && !!(overwrite.allow.bitfield & ~memberPermissions)
  })
}

async function grant(guild: Guild, user: User, id: string, reason?: string) {
  if (!approved(id)) throw new Error('Role is not approved')
  const [role, member] = await Promise.all([
    guild.roles.fetch(id, { force: true }),
    guild.members.fetch({ user: user.id, force: true }),
    guild.members.fetchMe({ force: true }),
  ])
  // Role.editable checks Manage Roles and the bot's role hierarchy.
  if (!role || !grantable(role) || !member.manageable) throw new Error('Role cannot be assigned')
  await member.roles.add(role, reason)
}

export async function deliver(
  guild: Guild,
  user: User,
  flow: Flow,
  ctx: Context,
  interaction?: CommandInteraction,
) {
  const failures = new Set<number>()
  let effects = run(flow, ctx, failures)
  // A fallback can change reply visibility. Never defer publicly in that case.
  const privateDefer =
    flow.edges.some((e) => e.port === 'fail') || !effects.some((e) => e.type === 'reply' && !e.private)
  await interaction?.deferReply(privateDefer ? { flags: MessageFlags.Ephemeral } : {})
  let sent: Message | undefined
  for (let i = 0; i < effects.length; i++) {
    const action = effects[i]
    const payload = { content: action.message, allowedMentions: { parse: [] } }
    try {
      switch (action.type) {
        case 'role':
          if (interaction || !flow.nodes.some((n) => n.type === 'join' || n.type === 'boost'))
            throw new Error('Invalid role trigger')
          await grant(guild, user, action.message, action.reason)
          break
        case 'send': {
          const channel = destination(guild, action.channel, interaction?.channelId)
          if (!channel || !channel.isSendable()) throw new Error('Missing or ambiguous destination')
          sent = await channel.send(payload)
          break
        }
        case 'dm':
          await user.send(payload)
          break
        case 'react':
          if (!sent) throw new Error('No message to react to')
          await sent.react(action.message)
          break
        case 'reply':
          if (!interaction) throw new Error('No interaction to reply to')
          if (privateDefer && !action.private) {
            // Complete the private response first so the follow-up can be public.
            await interaction.editReply('Sending reply…')
            await interaction.followUp(payload)
            await interaction.deleteReply().catch(() => {})
          } else await interaction.editReply(payload)
          break
      }
    } catch (error) {
      if (!canRecover(flow, ctx, i, failures)) throw error
      failures.add(i)
      // Recompute the suffix without repeating any Discord requests.
      effects = run(flow, ctx, failures)
    }
  }
  if (interaction && !effects.some((e) => e.type === 'reply'))
    await interaction.editReply(effects.length ? 'Done.' : 'No actions matched.')
}

export function startDiscord(
  getFlows: () => Flow[],
  record: (id: string, ok: boolean) => void,
  db: RedisClientType | null = null,
  guard = usageGuard(),
) {
  const token = process.env.DISCORD_TOKEN?.trim()
  const guildId = process.env.DISCORD_GUILD_ID?.trim() || ''
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages],
    partials: [Partials.GuildMember],
    allowedMentions: { parse: [] },
  })
  let error: string | undefined
  let routes = layout(native)
  let registry: (ReturnType<typeof commandRegistry> & { canRestore?: boolean }) | undefined
  const getGuild = () => (client.isReady() ? client.guilds.cache.get(guildId) : undefined)

  function status() {
    const guild = getGuild()
    const invite = client.isReady()
      ? client.generateInvite({
          scopes: [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands],
          permissions: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AddReactions,
          ],
          guild: guildId,
          disableGuildSelect: true,
        })
      : undefined
    return {
      labels: routes.labels,
      discord: guildId ? 'https://discord.com/channels/' + guildId : undefined,
      connected: !!guild?.available,
      server: guild?.name || 'Local workspace',
      invite,
      error,
      roles: guild?.roles.cache.filter(grantable).map((r) => ({ id: r.id, name: r.name })) ?? [],
      channels:
        guild?.channels.cache
          .filter((c) => c.isSendable() && !c.isThread())
          .map((c) => ({ id: c.id, name: c.name })) ?? [],
    }
  }

  const render = !!(
    process.env.RENDER_EXTERNAL_URL ||
    process.env.RENDER_EXTERNAL_HOSTNAME ||
    process.env.RENDER === 'true'
  )
  async function update() {
    const guild = getGuild()
    if (!client.isReady()) return
    if (!guild?.available) {
      error = 'Invite Glitch to the configured server or check the server ID.'
      return
    }
    try {
      if (render) {
        if (!db?.isReady) throw new CommandConflict('Connect Redis to sync Discord commands.')
        registry ??= await cloudRegistry(db, client.user.id, guildId)
      } else {
        registry ??= commandRegistry(client.user.id, guildId)
      }
      routes = await syncCommands(
        guild,
        getFlows(),
        registry.managed,
        registry.persist,
        native,
        registry.canRestore,
      )
      registry.canRestore = false
      error = undefined
    } catch (reason) {
      error =
        reason instanceof CommandConflict
          ? reason.message
          : 'Discord sync failed. Check server access and the data folder, then retry.'
    }
  }
  let pending = Promise.resolve()
  function sync() {
    pending = pending.then(update)
    return pending
  }

  async function execute(flow: Flow, guild: Guild, user: User, interaction?: CommandInteraction) {
    let ok = false
    try {
      const trigger = flow.nodes.find((n) => n.type === 'command')
      const ctx: Context = {
        server: guild.name,
        user: `<@${user.id}>`,
        userName: user.username,
        channel:
          interaction?.channel && 'name' in interaction.channel ? (interaction.channel.name ?? '') : '',
        ...(trigger && interaction?.isChatInputCommand()
          ? readInputs(trigger, (name) => interaction.options.getString(name))
          : { text: '' }),
        target: interaction?.isUserContextMenuCommand()
          ? `<@${interaction.targetId}>`
          : interaction?.isMessageContextMenuCommand()
            ? interaction.targetMessage.url
            : '',
      }
      await deliver(guild, user, flow, ctx, interaction)
      ok = true
    } catch {
      if (interaction) {
        const content = 'Glitch could not finish this workflow. Check its settings and bot permissions.'
        const message = { content, flags: MessageFlags.Ephemeral as const }
        const alert = interaction.replied
          ? interaction.followUp(message)
          : interaction.deferred
            ? interaction.editReply(content)
            : interaction.reply(message)
        await alert.catch(() => {})
      }
    }
    record(flow.id, ok)
  }

  client.on(Events.MessageCreate, async (m) => {
    if (!db?.isReady || m.guildId !== guildId || m.author.bot || m.webhookId || m.system) return
    if (!guard.message(m.author.id)) return
    try {
      if (!(await switches(db, guildId).read()).includes('module:Rewards'))
        await economy(db, guildId).message(m.author.id, m.author.username)
    } catch {
      console.warn('Could not award message XP.')
    }
  })
  client.on(Events.InteractionCreate, async (event) => {
    if (
      event.isButton() &&
      (event.customId === playId || event.customId === velvetId) &&
      event.inCachedGuild() &&
      event.guildId === guildId &&
      event.message.author.id === client.user?.id
    ) {
      try {
        if (
          !guard.command(event.user.id) ||
          !db?.isReady ||
          isDisabled(event.customId === velvetId ? 'velvet' : 'land', await switches(db, guildId).read())
        ) {
          await event.reply({
            flags: MessageFlags.Ephemeral,
            content: 'This game is unavailable. Try again later.',
          })
        } else await launch(event)
      } catch {
        if (!event.replied && !event.deferred)
          await event
            .reply({
              flags: MessageFlags.Ephemeral,
              content: 'Could not launch. Try again from a voice channel.',
            })
            .catch(() => {})
      }
      return
    }
    if (
      event.isButton() &&
      event.customId === enterId &&
      event.inCachedGuild() &&
      event.guildId === guildId &&
      event.message.author.id === client.user?.id
    ) {
      if (!guard.command(event.user.id)) {
        await event
          .reply({ content: 'Command limit reached.', flags: MessageFlags.Ephemeral })
          .catch(() => {})
        return
      }
      try {
        await event.deferReply({ flags: MessageFlags.Ephemeral })
        if (!db?.isReady || isDisabled('giveaway', await switches(db, guildId).read()))
          throw new Feedback('Giveaways are unavailable here.')
        const result = await raffle(
          db,
          keyFor(guildId, event.channelId),
          event.user.id,
          'enter',
          event.message.id,
        )
        await event.editReply({ content: result, allowedMentions: { parse: [] } })
      } catch (e) {
        await event
          .editReply(e instanceof Feedback ? e.message : 'Could not enter. Please try again.')
          .catch(() => {})
      }
      return
    }
    if (
      !event.isCommand() ||
      !event.inCachedGuild() ||
      event.guildId !== guildId ||
      event.commandGuildId !== guildId ||
      !registry?.managed.has(event.commandId)
    )
      return
    if (!guard.command(event.user.id)) {
      await event
        .reply({
          content: 'Command limit reached. Try later. Daily limits reset at midnight UTC.',
          flags: MessageFlags.Ephemeral,
        })
        .catch(() => {})
      return
    }
    const name = event.isChatInputCommand()
      ? routes.resolve(event.commandName, event.options.getSubcommand(false))
      : event.commandName
    if (event.isChatInputCommand() && native.some((s) => s.name === name)) {
      try {
        await dispatch(event, name, db)
        record('/' + name, true)
      } catch {
        record('/' + name, false)
        const content = 'Command failed. Check bot permissions and storage.'
        await (
          event.deferred || event.replied
            ? event.editReply(content)
            : event.reply({ content, flags: MessageFlags.Ephemeral })
        ).catch(() => {})
      }
      return
    }
    const flow = getFlows().find(
      (f) =>
        f.enabled &&
        f.nodes.some((block) => {
          const spec = commandFor(block)
          return spec?.type === event.commandType && spec.name === name
        }),
    )
    if (flow) await execute(flow, event.guild, event.user, event)
    else
      await event
        .reply({ content: 'This command is disabled.', flags: MessageFlags.Ephemeral })
        .catch(() => {})
  })
  async function memberEvent(
    member: GuildMember | PartialGuildMember,
    type: 'join' | 'leave' | 'boost',
  ) {
    if (member.guild.id !== guildId) return
    for (const flow of getFlows()) {
      if (flow.enabled && flow.nodes.some((n) => n.type === type)) {
        if (!guard.member(member.id)) return
        await execute(flow, member.guild, member.user)
      }
    }
  }
  client.on(Events.GuildMemberAdd, async (m) => {
    if (m.guild.id !== guildId) return
    await memberEvent(m, 'join')
    await greet(m, getFlows(), () => guard.member(m.id)).catch(() =>
      console.warn('Glitch HQ welcome failed. Check channel access.'),
    )
  })
  client.on(Events.GuildMemberRemove, (m) => memberEvent(m, 'leave'))
  client.on(Events.GuildMemberUpdate, (before, after) => {
    if (!before.partial && !before.premiumSinceTimestamp && after.premiumSinceTimestamp)
      return memberEvent(after, 'boost')
  })
  if (render)
    db?.on('ready', () => {
      if (client.isReady()) void sync()
    })
  client.on(Events.ClientReady, sync)
  function syncGuild(guild: Guild) {
    if (guild.id === guildId) void sync()
  }
  client.on(Events.GuildCreate, syncGuild)
  client.on(Events.GuildAvailable, syncGuild)
  client.on(Events.GuildDelete, syncGuild)
  client.on(Events.ShardDisconnect, (event) => {
    if (event.code === 4014)
      error = 'Enable Server Members Intent in the Discord Developer Portal, then restart.'
  })
  client.on(Events.Error, () => {
    error = 'Discord connection error.'
  })

  if (token && /^\d{17,20}$/.test(guildId)) {
    void client.login(token).catch(() => {
      error = 'Discord login failed. Check the token and Server Members Intent, then restart.'
    })
  } else if (token || guildId)
    error = 'Set both DISCORD_TOKEN and a valid DISCORD_GUILD_ID, then restart.'
  return {
    status,
    sync,
    owner: () => getGuild()?.ownerId,
    async member(id: string) {
      const g = getGuild()
      if (!g?.available || !/^\d{17,20}$/.test(id)) return false
      return !!(await g.members.fetch({ user: id, force: true }).catch(() => null))
    },
  }
}
