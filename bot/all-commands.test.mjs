import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from 'redis'
import { Collection, PermissionsBitField, ChannelType } from 'discord.js'
import { dispatch, native } from '../native.ts'
import { categories } from '../directory.ts'

const url = process.env.REDIS_TEST_URL
const owner = '100000000000000001',
  guest = '100000000000000002',
  bot = '100000000000000003'
const image = () => 'https://example.org/avatar.png'
const ok = async () => true
function fixture() {
  const guildId = 'test-' + randomUUID()
  const all = new PermissionsBitField(PermissionsBitField.All)
  const createdTimestamp = Date.now() - 86400000
  const role = {
    id: '42',
    name: 'Helpers',
    editable: true,
    permissions: new PermissionsBitField(),
    color: 0,
    hexColor: '#000000',
    createdTimestamp,
    delete: ok,
    setName: ok,
    setColors: ok,
    setMentionable: ok,
  }
  const cache = new Collection()
  const thread = {
    id: '44',
    type: ChannelType.PrivateThread,
    ownerId: bot,
    members: { add: ok },
    send: ok,
    setArchived: async (value) => (thread.archived = value),
  }
  const post = {
    id: '100000000000000004',
    url: 'https://discord.com/test',
    edit: ok,
    bulkDeletable: true,
    author: { id: bot, bot: true },
    createdTimestamp: Date.now(),
  }
  const sent = []
  const room = {
    id: '43',
    name: 'test',
    type: ChannelType.GuildText,
    createdTimestamp,
    isThread: () => false,
    isTextBased: () => true,
    isSendable: () => true,
    permissionsFor: () => all,
    threads: { create: async () => thread },
    send: async (data) => {
      sent.push(data)
      if (data.poll)
        post.poll = { ...data.poll, answers: data.poll.answers.map((a) => ({ ...a, voteCount: 0 })) }
      return post
    },
    messages: {
      edit: ok,
      fetch: async (opts) => (opts.message ? post : new Collection([[post.id, post]])),
    },
    bulkDelete: async (ids) => new Set(ids),
    setRateLimitPerUser: ok,
    permissionOverwrites: {
      cache,
      edit: async (r, p) =>
        cache.set(r.id, {
          deny: new PermissionsBitField(p.SendMessages === false ? ['SendMessages'] : []),
          allow: new PermissionsBitField(),
        }),
    },
  }
  const members = new Collection()
  for (const id of [owner, guest, bot]) {
    const roles = new Collection([[role.id, role]])
    const username = id === owner ? 'Host' : id === guest ? 'Player' : 'Glitch'
    members.set(id, {
      id,
      displayName: username,
      user: { id, username, bot: id === bot, discriminator: '1234', createdTimestamp, bannerURL: image },
      displayAvatarURL: image,
      joinedTimestamp: createdTimestamp,
      permissions: id === guest ? new PermissionsBitField() : all,
      roles: {
        cache: roles,
        highest: role,
        add: async () => roles.set(role.id, role),
        remove: async () => roles.delete(role.id),
      },
      manageable: true,
      kickable: true,
      bannable: true,
      moderatable: true,
      voice: { channel: room, setDeaf: ok },
      kick: ok,
      ban: ok,
      timeout: ok,
      setNickname: ok,
    })
  }
  const guild = {
    id: guildId,
    name: 'Studio',
    ownerId: owner,
    createdTimestamp,
    premiumTier: 1,
    memberCount: 3,
    iconURL: image,
    members: {
      cache: members,
      me: members.get(bot),
      fetch: async (q) => members.get(q.user ?? q),
      unban: ok,
    },
    roles: {
      cache: new Collection([[role.id, role]]),
      everyone: { id: guildId },
      fetch: async () => role,
      create: async () => role,
    },
    channels: { cache: new Collection([[room.id, room]]), fetch: async () => thread },
    emojis: { cache: new Collection([['1', { name: 'wave' }]]) },
  }
  const client = {
    user: members.get(bot).user,
    users: { fetch: async (id) => members.get(id).user },
    ws: { ping: 12 },
    fetchInvite: async () => ({ guild, memberCount: 3, presenceCount: 2 }),
  }
  return { guildId, guild, client, role, room, thread, post, sent, all, members }
}

function lookup(url) {
  const endpoints = {
    'api.thecatapi.com': [{ url: 'https://cdn2.thecatapi.com/test.jpg' }],
    'dog.ceo': { message: 'https://images.dog.ceo/test.jpg' },
    'api.github.com': { full_name: 'nodejs/node', stargazers_count: 50, pushed_at: '2026-01-01' },
    'itunes.apple.com': { results: [{ trackName: 'Yellow' }] },
    'pokeapi.co': { name: 'pikachu', types: [], stats: [] },
    'api.wheretheiss.at': { latitude: 1, longitude: 2, altitude: 400, timestamp: 1700000000 },
  }
  return Response.json(endpoints[new URL(url).hostname])
}

test(
  'exercise the full slash registry with isolated Redis and simulated Discord',
  { skip: !url },
  async (t) => {
    assert.equal(new URL(url).hostname, '127.0.0.1')
    const db = createClient({ url, socket: { reconnectStrategy: false } })
    await db.connect()
    const { guildId, guild, client, role, room, thread, post, sent, all, members } = fixture()
    t.after(async () => {
      try {
        for await (const keys of db.scanIterator({ MATCH: '*' + guildId + '*' }))
          if (keys.length) await db.del(keys)
      } finally {
        db.destroy()
      }
    })
    let now = Date.now()
    t.mock.method(Date, 'now', () => now)
    t.mock.method(globalThis, 'fetch', lookup)
    const tested = new Set()
    async function run(path, expected, values = {}, actor = owner) {
      await t.test('/' + path, async () => {
        now += 3000
        const [name, sub] = path.split(' ')
        const channel = path === 'ticket close' ? thread : room
        const member = members.get(actor)
        const get = (k) => values[k] ?? null
        const options = {
          getString: get,
          getInteger: get,
          getBoolean: get,
          getSubcommand: () => sub ?? null,
          getChannel: () => room,
          getRole: () => role,
          getUser: (k) => members.get(get(k))?.user ?? null,
          getMember: (k) => members.get(get(k)) ?? null,
        }
        let reply
        await dispatch(
          {
            guildId,
            guild,
            client,
            id: post.id,
            commandName: name,
            channel,
            channelId: channel.id,
            member,
            user: member.user,
            memberPermissions: member.permissions,
            appPermissions: all,
            options,
            deferReply: ok,
            launchActivity: async () => {
              reply = { content: 'Glitch Land launched', allowedMentions: { parse: [] } }
            },
            reply: (data) => {
              if (name === 'land' || name === 'line' || name === 'velvet') reply = data
              else assert.fail(data.content)
            },
            editReply: (data) => {
              reply = data
            },
          },
          name,
          db,
        )
        assert.deepEqual(reply.allowedMentions.parse, [])
        const output = reply.content ?? JSON.stringify(reply.embeds)
        assert.match(output, expected)
        assert.doesNotMatch(output, /undefined|\bNaN\b|Redis was unavailable|could not be updated/i)
        assert.ok((reply.content?.length ?? 0) <= 2000)
        tested.add(path)
      })
    }
    const user = { user: guest }
    await run('ticket setup', /Tickets open/)
    await run('ticket open', /support thread/, {}, guest)
    await run('ticket status', /open ticket/, {}, guest)
    await run('ticket close', /Archived/, {}, guest)
    await run('giveaway create', /Giveaway open/, { prize: 'Badge' })
    await run('giveaway enter', /enter|entry|joined/i, {}, guest)
    await run('giveaway status', /Badge/)
    await run('giveaway draw', new RegExp('Winner <@' + guest + '>'))
    await run('giveaway create', /Giveaway open/, { prize: 'Second' })
    await run('giveaway cancel', /cancel/i)
    for (const name of [
      'guide',
      'support',
      'links',
      'socials',
      'apply',
      'schedule',
      'partners',
      'perks',
      'demo',
    ]) {
      await run('configure set', /Saved/, { name, response: 'Welcome to {server}' })
      await run(name === 'demo' ? 'custom' : name, /Welcome to Studio/, { name })
    }
    await run('configure list', /demo/)
    await run('configure reset', /Cleared/, { name: 'demo' })
    await run('choose', /My pick/, { choices: 'A|B' })
    await run('teams', /Team 2/, { players: 'A|B|C|D', count: 2 })
    await run('8ball', /🎱/, { question: 'Ready?' })
    await run('cat', /cdn2.thecatapi.com/)
    for (const name of ['dog', 'pug']) await run(name, /images.dog.ceo/)
    await run('dadjoke', /.{15}/)
    await run('flip', /Heads|Tails/)
    await run('rps', /You chose rock/, { choice: 'rock' })
    await run('roll', /\d/, { size: 'd20', count: 2 })
    await run('pokemon', /pikachu/, { name: 'pikachu' })
    const utc = '2099-01-01 00:00'
    await run('timestamp', /Copy/, { utc })
    await run('countdown', /Show · <t:/, { utc, event: 'Show' })
    await run('ping', /12 ms/)
    await run('github', /50 stars/, { repo: 'nodejs/node' })
    await run('itunes', /Yellow/, { song: 'Yellow' })
    await run('space', /ISS/)
    await run('poll create', /Vote started/, { question: 'When?', choices: 'Now|Later' })
    await run('poll show', /Now · 0 votes/, { message: post.id })
    await run('color', /abcdef/i, { hex: 'abcdef' })
    await run('randomcolor', /#[a-f0-9]{6}/i)
    await run('distance', /111.19 km/, { from: '0,0', to: '0,1' })
    await run('inviteinfo', /Studio/, { code: 'example' })
    await run('servericon', /avatar.png/)
    await run('banner', /avatar.png/, user)
    await run('channelinfo', /43/)
    await run('joined', /Player joined/, user)
    await run('accountage', /Player created/, user)
    await run('permissions', /ViewChannel/)
    await run('boosts', /Boost tier 1/)
    await run('bots', /Glitch/)
    await run('avatar', /avatar.png/, user)
    await run('emotes', /1 emoji/)
    await run('membercount', /3 members/)
    await run('serverinfo', /Studio/)
    await run('whois', /Player/, user)
    await run('discrim', /<@/, { number: '1234' })
    await run('members', /3 members/)
    await run('roles', /Helpers/)
    await run('roleinfo', /Helpers/)
    const tag = { name: 'rules', content: 'Play fair' }
    await run('tag create', /saved/, tag)
    await run('tag get', /posted/, tag)
    await run('tags', /rules/)
    await run('tag edit', /saved/, { ...tag, content: 'Be fair' })
    await run('tag delete', /deleted/, tag)
    await run('announce', /published/, { message: 'News' })
    await run('addrole', /Created role/, { name: role.name })
    await run('rolename', /renamed/, { name: 'Team' })
    await run('role remove', /removed/, user)
    await run('role add', /assigned/, user)
    await run('role toggle', /removed/, user)
    await run('rolecolor', /updated/, { hex: 'ff0000' })
    await run('mentionable', /updated/, { enabled: true })
    await run('delrole', /removed/, { confirm: role.name })
    await run('slowmode', /interval updated/, { seconds: 5 })
    await run('nick', /nickname has changed/, { name: 'Glitch' })
    await run('setnick', /Nickname updated/, { ...user, name: 'Nova' })
    const record = { ...user, id: 1, reason: 'Example', text: 'Sample' }
    await run('warn', /case #1/, record)
    await run('warnings', /#1/, user)
    await run('case', /Example/, record)
    await run('reason', /updated/, { ...record, reason: 'Revised' })
    await run('modlogs', /Revised/, user)
    await run('modstats', /warn/, { user: owner })
    await run('delwarn', /retired/, record)
    await run('warn', /case #2/, record)
    await run('clearwarn', /cleared/, user)
    await run('note', /saved/, record)
    await run('notes', /Sample/, user)
    await run('editnote', /updated/, { ...record, text: 'Changed' })
    await run('delnote', /deleted/, record)
    await run('clearnotes', /cleared/, user)
    for (const [name, answer] of Object.entries({
      deafen: /Voice/,
      undeafen: /Voice/,
      ban: /banned/,
      kick: /removed/,
      mute: /applied/,
      unmute: /lifted/,
      softban: /finished/,
    }))
      await run(name, answer, { ...user, minutes: 10, reason: 'Example' })
    await run('unban', /Ban lifted/, { id: guest })
    await run('clean', /Removed 1/, { count: 1 })
    await run('purge', /Removed 1/, { count: 1 })
    await run('lock', /paused/)
    await run('unlock', /restored/)
    await run('land', /Glitch Land/)
    await run('line', /Glitch Land/)
    await run('velvet', /Velvet Signal/)
    await run('give points', /50 demo points/, { ...user, amount: 50 })
    await run('daily', /Balance/)
    await run('work', /Balance/)
    await run('credits', /Sent 1/, { ...user, amount: 1 })
    await run('points increase', /11 points/, { ...user, amount: 10 })
    await run('points decrease', /10 points/, { ...user, amount: 1 })
    await run('points get', /10 points/, user)
    await run('points list', /XP|No ranked/)
    await run('leaderboard', /XP|No ranked/)
    await run('profile', /Player/, user)
    await run('shop', /buy or equip/)
    await run('link', /sync automatically/)
    await run('command', /Updated/, { name: 'ping', enabled: false })
    await run('diagnose', /disabled · Redis connected/, { name: 'ping' })
    await run('module', /Updated/, { name: categories[0], enabled: false })
    await run('modules', /· off/)
    const paths = native.flatMap((c) => {
      const subs = c.options?.filter((o) => o.type === 1) ?? []
      return subs.length ? subs.map((s) => c.name + ' ' + s.name) : [c.name]
    })
    assert.deepEqual(
      paths.filter((p) => !tested.has(p)),
      [],
    )
    assert.equal(thread.archived, true)
    assert.deepEqual(sent.find((m) => m.content?.includes('Winner'))?.allowedMentions.users, [guest])
  },
)
