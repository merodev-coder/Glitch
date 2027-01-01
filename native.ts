import { issuePass } from './land-link.ts'
import {
  ApplicationCommandType,
  MessageFlags,
  PermissionFlagsBits as P,
  type ApplicationCommandData,
  type ApplicationCommandOptionData,
} from 'discord.js'
import type { RedisClientType } from 'redis'
import { execute, specs } from './bot/commands.ts'
import { str, user, sub, int, bool, type Interaction } from './bot/core.ts'
import { directory, reserved, categories, isDisabled, grouped } from './directory.ts'
import { economy } from './progression/index.ts'
import { themes } from './progression/model.ts'
import { rewardError } from './membership.ts'

const optionalUser = { ...user, required: false }
const amount = int('amount', 'Number of points', 1_000_000)
const options: Record<string, ApplicationCommandOptionData[]> = {
  land: [bool('link', 'Get a private code to connect your player inside Glitch Land', false)],
  give: [
    sub('points', 'Give cosmetic-only Glitch Land points', [
      user,
      int('amount', 'Land points to grant', 10000),
    ]),
  ],
  credits: [optionalUser, { ...amount, required: false }],
  profile: [optionalUser],
  points: [
    sub('get', 'Check a balance', [optionalUser]),
    sub('list', 'Show server standings', []),
    sub('increase', 'Grant points', [user, amount]),
    sub('decrease', 'Remove points', [user, amount]),
  ],
  shop: [
    str('action', 'Theme action', 20, false, ['buy', 'equip']),
    str(
      'theme',
      'Dashboard theme',
      20,
      false,
      themes.map((t) => t.id),
    ),
  ],
  command: [str('name', 'Command name'), bool('enabled', 'Allow use')],
  module: [
    str(
      'name',
      'Category',
      30,
      true,
      categories.filter((c) => c !== 'Controls'),
    ),
    bool('enabled', 'Allow use'),
  ],
  diagnose: [str('name', 'Command name')],
}
export const native: ApplicationCommandData[] = [
  ...reserved.map(({ name, description, category }) => ({
    type: ApplicationCommandType.ChatInput as const,
    name,
    description,
    options: options[name] || [],
    ...(category === 'Controls' ? { defaultMemberPermissions: P.ManageGuild } : {}),
  })),
  ...specs.filter((c) => !grouped.includes(c.name)),
  ...specs.filter((c) => grouped.includes(c.name)),
]
export function switches(db: RedisClientType | null, guild: string) {
  const key = 'glitch:' + guild + ':disabled'
  return {
    async read(): Promise<string[]> {
      return db?.isReady ? db.sMembers(key) : []
    },
    async set(target: string, enabled: boolean) {
      if (
        !db?.isReady ||
        typeof enabled !== 'boolean' ||
        !directory.some(
          (e) => e.category !== 'Controls' && (e.name === target || 'module:' + e.category === target),
        )
      )
        throw new Error('Invalid setting')
      if (enabled) await db.sRem(key, target)
      else await db.sAdd(key, target)
    },
  }
}
export async function dispatch(i: Interaction, name: string, db: RedisClientType | null) {
  if (db && !db.isReady)
    return i.reply({
      content: 'Command settings unavailable. Try again shortly.',
      flags: MessageFlags.Ephemeral,
    })
  const config = switches(db, i.guildId)
  const entry = directory.find((e) => e.name === name)!
  const disabled = await config.read()
  if (isDisabled(name, disabled))
    return i.reply({ content: 'Disabled for this server.', flags: MessageFlags.Ephemeral })
  if (!reserved.includes(entry)) return execute(i, db, name)
  const link = name === 'land' && i.options.getBoolean('link')
  if (name === 'land' && !link && process.env.DISCORD_ACTIVITY_ENABLED !== 'false') {
    try {
      return await i.launchActivity()
    } catch (error) {
      // A rejected launch can still receive a private reply. Never retry an uncertain acknowledgement.
      const { status, code } = (error ?? {}) as { status?: number; code?: number }
      if (i.replied || i.deferred || code === 40060 || (status !== 400 && status !== 403)) throw error
    }
  }
  await i.deferReply({ flags: MessageFlags.Ephemeral })
  const respond = (content: string) => i.editReply({ content, allowedMentions: { parse: [] } })
  if (link) {
    if (!db) return respond('Glitch Land is offline. Try again later.')
    const pass = await issuePass(db, i.guildId, i.user.id, i.user.username)
    return respond(
      'Your private Glitch Land code is **' +
        pass +
        '**. Open Players in the Activity and enter it within two minutes. Never share this code. It gives access to your player and wardrobe.',
    )
  }
  if (name === 'land')
    return respond(
      'Open Glitch Land · ' +
        (process.env.PUBLIC_ORIGIN || 'https://glitch.merodev1310.workers.dev').replace(/\/$/, '') +
        '/?land · Join the same Discord voice channel to talk.',
    )
  const admin = i.member.permissions.has(P.ManageGuild) && i.memberPermissions.has(P.ManageGuild)
  if (entry.category === 'Controls') {
    if (!admin) return respond('Manage Server is required.')
    if (name === 'modules')
      return respond(
        categories.map((c) => c + ' · ' + (disabled.includes('module:' + c) ? 'off' : 'on')).join('\n'),
      )
    const input = i.options.getString('name', true).replace(/^\//, '')
    if (name === 'diagnose')
      return respond(
        directory.some((e) => e.name === input)
          ? input +
              ' · ' +
              (isDisabled(input, disabled) ? 'disabled' : 'enabled') +
              ' · Redis ' +
              (db?.isReady ? 'connected' : 'offline')
          : 'Unknown command.',
      )
    const target = name === 'module' ? 'module:' + input : input
    if (
      !directory.some(
        (e) => e.category !== 'Controls' && (target === e.name || target === 'module:' + e.category),
      )
    )
      return respond('Choose an editable command or module.')
    await config.set(target, i.options.getBoolean('enabled', true))
    return respond('Updated ' + input + '.')
  }
  if (!db?.isReady) return respond('Rewards need a Redis connection.')
  const service = economy(db, i.guildId),
    id = i.user.id
  const target = i.options.getUser('user'),
    n = i.options.getInteger('amount'),
    action = i.options.getSubcommand(false)
  try {
    if (name === 'link')
      return respond(
        'Sign in to Glitch with this Discord account. Your server rewards sync automatically. No code is required.',
      )
    if (name === 'daily' || name === 'work') {
      const p = await service[name](id, i.user.username)
      return respond(
        (p.earned ? '+' + p.earned + ' points' : 'Already claimed today.') + ' · Balance ' + p.points,
      )
    }
    if (name === 'leaderboard' || action === 'list') {
      const list = await service.leaderboard(10)
      return respond(
        list.map((p) => p.rank + '. ' + p.name + ' · Lv ' + p.level + ' · ' + p.xp + ' XP').join('\n') ||
          'No ranked members yet.',
      )
    }
    if (name === 'shop') {
      const op = i.options.getString('action'),
        sku = i.options.getString('theme')
      if (!sku || !op)
        return respond(
          themes.map((t) => t.id + ' · ' + t.price + ' points').join('\n') +
            '\nChoose buy or equip and a theme.',
        )
      const p = op === 'buy' ? await service.buy(id, sku) : await service.equip(id, sku)
      return respond(
        'Active theme: ' + p.theme + ' · Owned: ' + p.owned.join(', ') + ' · ' + p.points + ' points',
      )
    }
    if (target && (target.bot || !i.options.getMember('user')))
      return respond('Choose a member of this server.')
    if (name === 'give') {
      if (!target || !n || n < 1 || n > 10000 || !Number.isInteger(n))
        return respond('Choose a member and 1–10,000 points.')
      const p = await service.gift(target.id, n)
      return respond(
        'Glitch Land · <@' +
          target.id +
          '> now has ' +
          p.bonus +
          ' demo points (100,000 cap). Reopen the wardrobe to refresh.',
      )
    }
    if (name === 'credits' && n) {
      if (!target) return respond('Choose a recipient.')
      const p = await service.transfer(id, target.id, n)
      return respond('Sent ' + n + ' points. Balance ' + p.points)
    }
    if (name === 'points' && target && n) {
      if (!admin) return respond('Manage Server is required.')
      await service.adjust(target.id, action === 'increase' ? n : -n)
    }
    const p = await service.profile(target?.id || id, target?.username || i.user.username)
    return respond(
      p.name +
        ' · Level ' +
        p.level +
        ' · ' +
        p.xp +
        ' XP · ' +
        p.points +
        ' points · Rank ' +
        (p.rank || '—'),
    )
  } catch (e) {
    return respond(rewardError(e))
  }
}
