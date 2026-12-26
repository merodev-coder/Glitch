import { randomBytes } from 'node:crypto'
import type { RedisClientType } from 'redis'
import { economy } from './progression/index.ts'
import type { Session } from './auth.ts'
import type { Profile } from './progression/model.ts'

export async function linkCode(db: RedisClientType, guild: string, user: string) {
  const code = randomBytes(6).toString('base64url')
  if (!(await db.set('glitch:' + guild + ':link:' + code, user, { EX: 300, NX: true })))
    throw new Error('Retry link.')
  return code
}

export async function emailReport(
  to: string,
  profile: Profile,
  send = fetch,
  template = process.env.RESEND_TEMPLATE_ID?.trim(),
) {
  const res = await send('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.RESEND_FROM,
      to: [to],
      subject: 'Your Glitch progress',
      ...(template
        ? {
            template: {
              id: template,
              variables: {
                LEVEL: profile.level,
                XP: profile.xp,
                POINTS: profile.points,
                RANK: profile.rank ? '#' + profile.rank : 'Unranked',
                THEME: profile.theme,
              },
            },
          }
        : {
            text: [
              'Here is your latest Glitch snapshot.',
              'Level ' + profile.level + ' · ' + profile.xp + ' XP',
              'Rank ' + (profile.rank || 'Unranked') + ' · ' + profile.points + ' points',
              'Active theme: ' + profile.theme,
              'You requested this one-time update from the Glitch dashboard.',
            ].join('\n\n'),
          }),
    }),
  })
  if (!res.ok) throw new Error('Email unavailable')
}
export async function rewards(
  db: RedisClientType,
  guild: string,
  user: Session,
  email: string | undefined,
  page: number,
  body?: Record<string, unknown>,
  reserveEmail = () => true,
) {
  const connected = user.provider === 'discord' && user.authenticated && !!user.id
  const id = connected ? user.id! : user.id ? 'gh-' + user.id : 'local'
  const name = user.login || 'Local preview'
  const service = economy(db, guild)
  const canEmail = !!(email && process.env.RESEND_API_KEY && process.env.RESEND_FROM)
  const key = 'glitch:' + guild + ':' + id
  let earned = 0
  if (body) {
    switch (body.action) {
      case 'daily':
        earned = (await service.daily(id, name)).earned
        break
      case 'link': {
        if (
          connected ||
          !user.authenticated ||
          typeof body.code !== 'string' ||
          !/^[-_a-zA-Z0-9]{8}$/.test(body.code)
        )
          throw new Error('Check the link code.')
        const attempts = await db.incr(key + ':tries')
        if (attempts === 1) await db.expire(key + ':tries', 300)
        if (attempts > 8) throw new Error('Wait five minutes before retrying.')
        const target = await db.getDel('glitch:' + guild + ':link:' + body.code)
        if (!target) throw new Error('Code invalid or expired. Run /link again.')
        await service.merge(id, target)
        break
      }
      case 'buy':
      case 'equip':
        if (typeof body.sku !== 'string') throw new Error('Choose a theme.')
        await service[body.action](id, body.sku)
        break
      case 'email':
        if (!canEmail || !email || !(await db.set(key + ':mail', '1', { EX: 600, NX: true })))
          throw new Error('Email unavailable or recently sent.')
        if (!reserveEmail()) throw new Error('Email unavailable or recently sent.')
        await emailReport(email, await service.profile(id))
        break
      default:
        throw new Error('Invalid action.')
    }
  }
  const profile = await service.profile(id)
  const entries = await service.leaderboard(20, (page - 1) * 20)
  return {
    profile,
    entries: entries.map(({ name, rank, xp, level }) => ({ name, rank, xp, level, id: 'rank-' + rank })),
    page,
    earned,
    linked: connected || profile.id !== id,
    email: canEmail,
    login: user.authenticated,
  }
}
export function rewardError(e: unknown) {
  const message = e instanceof Error ? e.message : ''
  return /^(Wait five|Check the|Code invalid|Email unavailable or recently|This (GitHub|Discord)|Daily rewards|You do not have enough|Choose a theme|Unlock this theme|Invalid action)/.test(
    message,
  )
    ? message
    : 'Rewards are temporarily unavailable.'
}
