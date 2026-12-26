import { PermissionFlagsBits as P } from 'discord.js'
import {
  check,
  limit,
  int,
  prefix,
  store,
  str,
  target,
  text,
  timestamp,
  user,
  type Interaction,
  type Command,
} from './core.ts'
import type { RedisClientType } from 'redis'

type Case = { member: string; author: string; reason: string; action: string; at: number }
const canModerate = P.ModerateMembers
const page = int('page', 'Page number', 100000, false)
const id = int('id', 'Entry number', 2147483647)
const body = str('text', 'Private staff note', 350)
const reason = str('reason', 'Why this case was opened', 350)
const key = (i: Interaction) => prefix(i) + 'casebook:'
const subject = (i: Interaction) => i.options.getUser('user', true).id
const person = (i: Interaction) => [key(i), subject(i)] as const

export async function record(i: Interaction, db: RedisClientType, member: string, action: string) {
  const root = key(i)
  const entry: Case = {
    member,
    author: i.user.id,
    action,
    at: Date.now(),
    reason: i.options.getString('reason') || 'No reason provided',
  }
  const ref = String(await db.incr(root + 'sequence'))
  const save = db
    .multi()
    .hSet(root + 'entries', ref, JSON.stringify(entry))
    .zAdd(root + 'history:' + member, { value: ref, score: +ref })
    .hIncrBy(root + 'staff:' + entry.author, action, 1)
  if (action === 'warn') save.zAdd(root + 'active:' + member, { value: ref, score: +ref })
  await save.exec()
  return ref
}
function line(n: string, c: Case) {
  return '#' + n + ' · ' + c.action + ' · ' + timestamp(c.at) + ' · by <@' + c.author + '>\n' + c.reason
}
async function history(i: Interaction, db: RedisClientType, name: string) {
  const [root, member] = person(i)
  const ref = name === 'warnings' ? 'active:' : 'history:'
  const offset = ((i.options.getInteger('page') || 1) - 1) * 4
  const ids = await db.zRange(root + ref + member, offset, offset + 3, { REV: true })
  if (!ids.length) return 'No entries on this page.'
  const cases = await db.hmGet(root + 'entries', ids)
  return limit(
    cases
      .map((value, j) => (value ? line(ids[j], JSON.parse(value)) : 'Entry unavailable'))
      .join('\n\n'),
  )
}
async function getEntry(i: Interaction, db: RedisClientType) {
  const ref = String(i.options.getInteger('id', true))
  const value = await db.hGet(key(i) + 'entries', ref)
  check(value, 'Case not found.')
  return { ref, c: JSON.parse(value) as Case }
}

const noteKey = (i: Interaction) => key(i) + 'notes:' + subject(i)
function writer(i: Interaction, record: Case) {
  check(
    i.user.id === record.author || i.memberPermissions.has(P.ManageGuild),
    'Only the author or a server manager can edit this entry.',
  )
}

export const staff = {
  warn: {
    permission: canModerate,
    options: [user, reason],
    async run(i, db) {
      await target(i)
      return 'Warning recorded in case #' + (await record(i, store(db), subject(i), 'warn')) + '.'
    },
  },
  warnings: {
    permission: canModerate,
    options: [user, page],
    run: (i, db, name) => history(i, store(db), name),
  },
  modlogs: {
    permission: canModerate,
    options: [user, page],
    run: (i, db, name) => history(i, store(db), name),
  },
  case: {
    permission: canModerate,
    options: [id],
    async run(i, db) {
      const { ref, c } = await getEntry(i, store(db))
      return 'Member · ' + c.member + '\n' + line(ref, c)
    },
  },
  reason: {
    permission: canModerate,
    options: [id, reason],
    async run(i, db) {
      const data = store(db)
      const { ref, c } = await getEntry(i, data)
      writer(i, c)
      await data.hSet(key(i) + 'entries', ref, JSON.stringify({ ...c, reason: text(i, 'reason') }))
      return 'Case #' + ref + ' updated.'
    },
  },
  modstats: {
    permission: canModerate,
    options: [user],
    async run(i, db) {
      const tally = await store(db).hGetAll(key(i) + 'staff:' + subject(i))
      return (
        Object.entries(tally)
          .map(([name, count]) => name + ' · ' + count)
          .join('\n') || 'No logged actions.'
      )
    },
  },
  clearwarn: {
    permission: P.ManageGuild,
    options: [user],
    async run(i, db) {
      await target(i)
      await store(db).del(key(i) + 'active:' + subject(i))
      return 'Active warnings cleared. Their case records remain in the history.'
    },
  },
  delwarn: {
    permission: canModerate,
    options: [user, id],
    async run(i, db) {
      await target(i)
      const removed = await store(db).zRem(
        key(i) + 'active:' + subject(i),
        String(i.options.getInteger('id', true)),
      )
      return removed ? 'Warning retired.' : 'No active warning with that number for this member.'
    },
  },
  note: {
    permission: canModerate,
    options: [user, body],
    async run(i, db) {
      const data = store(db)
      const ref = String(await data.incr(key(i) + 'notes'))
      const entry: Case = {
        author: i.user.id,
        member: subject(i),
        action: 'note',
        at: Date.now(),
        reason: text(i, 'text'),
      }
      await data.hSet(noteKey(i), ref, JSON.stringify(entry))
      return 'Staff note #' + ref + ' saved.'
    },
  },
  notes: {
    permission: canModerate,
    options: [user, page],
    async run(i, db) {
      const all = await store(db).hGetAll(noteKey(i))
      const offset = ((i.options.getInteger('page') || 1) - 1) * 4
      return (
        limit(
          Object.keys(all)
            .sort((a, b) => +b - +a)
            .slice(offset, offset + 4)
            .map((ref) => line(ref, JSON.parse(all[ref])))
            .join('\n\n'),
        ) || 'No notes on this page.'
      )
    },
  },
  editnote: {
    permission: canModerate,
    options: [user, id, body],
    async run(i, db) {
      const data = store(db)
      const ref = String(i.options.getInteger('id', true))
      const value = await data.hGet(noteKey(i), ref)
      check(value, 'No matching note.')
      const note: Case = JSON.parse(value)
      writer(i, note)
      const edited = await data.eval(
        "if redis.call('HGET',KEYS[1],ARGV[1]) == ARGV[2] then redis.call('HSET',KEYS[1],ARGV[1],ARGV[3]); return 1 end return 0",
        {
          keys: [noteKey(i)],
          arguments: [ref, value, JSON.stringify({ ...note, reason: text(i, 'text') })],
        },
      )
      return edited ? 'Note updated.' : 'The note has changed. Reopen it before editing.'
    },
  },
  delnote: {
    permission: canModerate,
    options: [user, id],
    async run(i, db) {
      const data = store(db)
      const ref = String(i.options.getInteger('id', true))
      const value = await data.hGet(noteKey(i), ref)
      check(value, 'No matching note.')
      writer(i, JSON.parse(value))
      await data.hDel(noteKey(i), ref)
      return 'Note deleted.'
    },
  },
  clearnotes: {
    permission: P.ManageGuild,
    options: [user],
    async run(i, db) {
      await store(db).del(noteKey(i))
      return 'Member notes cleared.'
    },
  },
} satisfies Record<string, Command>
