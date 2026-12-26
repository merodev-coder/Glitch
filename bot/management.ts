import { PermissionFlagsBits as P, type Role } from 'discord.js'
import {
  str,
  sub,
  check,
  channel,
  audit,
  int,
  bool,
  target,
  user,
  text,
  role,
  parseHex,
  checkChannel,
  type Command,
  type Interaction,
} from './core.ts'

const name = str('name', 'New name', 80)
const nickname = str('name', 'Server nickname', 32)
const roleAccess = P.ManageRoles
// Role membership, deletion and mentionability can change private channel access.
// Limit these to administrators, and preserve both the caller's and bot's hierarchy.
export function canEdit(i: Interaction, r: Role) {
  return (
    r.id !== i.guildId &&
    !r.managed &&
    r.editable &&
    (i.guild.ownerId === i.user.id || i.member.roles.highest.comparePositionTo(r) > 0)
  )
}
async function editable(i: Interaction) {
  const id = i.options.getRole('role', true).id
  const r = await i.guild.roles.fetch(id, { force: true })
  check(r && canEdit(i, r), 'Choose an unmanaged role below both you and Glitch.')
  return r
}

export const management = {
  announce: {
    permission: P.ManageGuild,
    options: [channel, str('message', 'Announcement, up to 1800 characters', 1800)],
    async run(i) {
      const room = checkChannel(i, P.SendMessages)
      const msg = await room.send({ content: text(i, 'message'), allowedMentions: { parse: [] } })
      return 'Announcement published · ' + msg.url
    },
  },
  addrole: {
    permission: roleAccess,
    options: [
      name,
      str('color', 'Six-digit hex value', 7, false),
      bool('hoist', 'Show the role separately', false),
    ],
    async run(i) {
      const hex = i.options.getString('color')
      const result = await i.guild.roles.create({
        name: text(i, 'name'),
        permissions: [],
        hoist: i.options.getBoolean('hoist') ?? false,
        ...(hex ? { colors: { primaryColor: parseHex(hex) } } : {}),
        reason: audit(i),
      })
      return 'Created role ' + result.name + ' · ' + result.id
    },
  },
  delrole: {
    permission: P.Administrator,
    options: [role, str('confirm', 'Type the complete role name to confirm deletion')],
    async run(i) {
      const r = await editable(i)
      check(r.name === i.options.getString('confirm'), 'Confirmation must match the role name exactly.')
      await r.delete(audit(i))
      return 'Role removed.'
    },
  },
  rolename: {
    permission: roleAccess,
    options: [role, name],
    async run(i) {
      const r = await editable(i)
      await r.setName(text(i, 'name'), audit(i))
      return 'Role renamed.'
    },
  },
  rolecolor: {
    permission: roleAccess,
    options: [role, str('hex', 'Six-digit hex color', 7)],
    async run(i) {
      const r = await editable(i)
      await r.setColors({ primaryColor: parseHex(text(i, 'hex')) }, audit(i))
      return 'Role color updated.'
    },
  },
  mentionable: {
    permission: P.Administrator,
    options: [role, bool('enabled', 'Allow everyone to mention this role')],
    async run(i) {
      const r = await editable(i)
      await r.setMentionable(i.options.getBoolean('enabled', true), audit(i))
      return 'Mention permissions updated.'
    },
  },
  role: {
    permission: P.Administrator,
    options: ['add', 'remove', 'toggle'].map((action) =>
      sub(action, 'Change membership of a server role', [user, role]),
    ),
    async run(i) {
      const member = await target(i)
      const r = await editable(i)
      check(member.manageable && !member.user.bot, 'Choose a manageable human member.')
      check(!r.permissions.has(P.Administrator), 'Glitch cannot grant or revoke administrator access.')
      const action = i.options.getSubcommand()
      const giving = action === 'add' || (action === 'toggle' && !member.roles.cache.has(r.id))
      if (giving) await member.roles.add(r, audit(i))
      else await member.roles.remove(r, audit(i))
      return giving ? 'Role assigned.' : 'Role removed from the member.'
    },
  },
  slowmode: {
    permission: P.ManageChannels,
    options: [channel, int('seconds', 'Delay between posts, or zero to disable', 21600, true, 0)],
    async run(i) {
      const room = checkChannel(i, P.ManageChannels)
      await room.setRateLimitPerUser(i.options.getInteger('seconds', true), audit(i))
      return 'Posting interval updated in ' + room.name + '.'
    },
  },
  nick: {
    permission: P.ManageGuild,
    options: [nickname],
    async run(i) {
      await i.guild.members.me!.setNickname(text(i, 'name'), audit(i))
      return 'Glitch’s server nickname has changed.'
    },
  },
  setnick: {
    permission: P.ManageNicknames,
    options: [user, nickname],
    async run(i) {
      const member = await target(i)
      check(member.manageable, 'Glitch must outrank the selected member.')
      await member.setNickname(text(i, 'name'), audit(i))
      return 'Nickname updated.'
    },
  },
} satisfies Record<string, Command>
