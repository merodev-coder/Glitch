import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { randomUUID } from 'node:crypto'
import { createClient } from 'redis'
import { club } from './velvet-server.ts'
const url = process.env.REDIS_TEST_URL
assert.equal(new URL(url).hostname, '127.0.0.1')
const db = createClient({ url })
await db.connect()
const guild = randomUUID()
const handle = club(
  guild,
  db,
  async (req) => ({ session: { authenticated: true, id: req.id, login: req.id } }),
  async () => true,
  () => true,
)
const server = await preview({ preview: { host: '127.0.0.1', port: 42849, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
const btn = (p, name) => p.getByRole('button', { name, exact: true })
async function seat(id, width, height) {
  const p = await browser.newPage({ viewport: { width, height } })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(18000)
  await p.route('**/api/velvet', async (route) => {
    const req = Object.assign(Readable.from([route.request().postData()]), {
      method: 'POST',
      id,
      headers: { origin: 'http://127.0.0.1:42849', 'content-type': 'application/json' },
    })
    await handle(req, (status, json) => {
      const v = json.signal?.room
      if (v)
        v.seats.forEach((s, i) => {
          if (i !== v.me) assert.deepEqual(s.hand, [])
        })
      return route.fulfill({ status, json })
    })
  })
  await p.route('**/api/land', (r) => {
    errors.push('Unexpected plaza request')
    return r.abort()
  })
  await p.goto('http://127.0.0.1:42849/?velvet')
  await btn(p, 'Create table').waitFor()
  assert.equal(await p.locator('.gl-land').count(), 0)
  return p
}
try {
  const a = await seat('Mira', 1280, 720),
    b = await seat('Sol', 390, 844)
  await btn(a, 'Create table').click()
  const code = (await a.locator('.vs-code').innerText()).trim()
  assert.match(code, /^[A-Z2-9]{7}$/)
  await b.getByLabel('Table code').fill(code)
  await btn(b, 'Join').click()
  await a.locator('.vs-row').getByText('Sol', { exact: true }).waitFor()
  await a.locator('.vs-menu input').uncheck()
  await btn(a, 'Start Seals').click()
  await a.locator('.vs-card').first().click()
  await a.locator('.vs-plays .vs-go').click()
  await btn(b, 'Call bluff').click()
  await Promise.all([a, b].map((p) => p.locator('.vs-award h2').waitFor()))
  console.log(
    'Reveal',
    await a.locator('.vs-award h2').textContent(),
    await b.locator('.vs-award h2').textContent(),
  )
  assert.equal(
    await a.locator('.vs-award small').textContent(),
    await b.locator('.vs-award small').textContent(),
  )
  await a.getByText(/Round 2/).waitFor()
  await btn(b, 'Leave').click()
  await btn(b, 'Leave now').click()
  await btn(b, 'Create table').waitFor()
  await b.getByRole('dialog').waitFor({ state: 'hidden' })
  await a.locator('.vs-label').getByText(/CPU/).waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Private game passed across two browsers, including hand redaction, a challenge, next deal and CPU handoff',
  )
} finally {
  await browser.close()
  await server.close()
  await db.del(['profiles', 'xp'].map((k) => 'glitch:' + guild + ':' + k))
  db.destroy()
}
