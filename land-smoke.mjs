// Run after npm run build. Intercept Discord and API calls so no live accounts are needed.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'
const server = await preview({ preview: { host: '127.0.0.1', port: 42848, strictPort: true } })
const local = 'http://127.0.0.1:42848'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 680 } })
  page.setDefaultTimeout(18000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const snapshot = (token) => ({
    token,
    count: 1,
    players: [],
    wallet: { points: 24, bonus: 0, items: [], look: {} },
    me: { id: '42', name: 'Tester', x: 0, y: 24, game: '', look: {} },
  })
  let checks = 0
  await page.route('**/api/session', (r) => {
    if (++checks === 1) return r.abort()
    if (checks === 2) return r.fulfill({ status: 503, body: '{}' })
    return r.fulfill({
      json: { authenticated: true, configured: true, owner: false, login: 'Tester', id: '42' },
    })
  })
  await page.route('**/api/rewards', (r) => r.fulfill({ json: { profile: { theme: 'base' } } }))
  await page.goto(local)
  await page.locator('.lp-shortcut').filter({ hasText: 'Dashboard' }).waitFor()
  assert.equal(checks, 3)
  console.log('Saved login recovered')
  let resumed = false,
    handshake = false,
    paired = false
  await page.route('**/api/land', (r) => {
    const body = r.request().postDataJSON()
    if (body.activity) {
      handshake = true
      return r.fulfill({ json: { oauth: false } })
    }
    if (body.pass === 'ABC123ABC123') paired = true
    if (body.join && body.resume === '42' && body.token === 'initial') resumed = true
    if (!body.join && body.token === 'initial') return r.fulfill({ status: 401, body: '{}' })
    return r.fulfill({ json: snapshot(paired ? 'linked' : resumed ? 'restored' : 'initial') })
  })
  await page.goto(local + '/?land')
  await page.waitForRequest(
    (req) => req.url().endsWith('/api/land') && req.postDataJSON()?.token === 'restored',
  )
  assert.ok(resumed)
  console.log('Rejoined after game expiry')
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('Settings').click()
  assert.equal(await button('Unlimited').getAttribute('aria-pressed'), 'true')
  await button('Balanced').click()
  assert.equal(await button('60').getAttribute('aria-pressed'), 'true')
  await button('Ultimate FPS').click()
  assert.equal(await button('Unlimited').getAttribute('aria-pressed'), 'true')
  await button('Back ↗').click()
  const map = () => page.locator('.gl-map canvas').evaluate((c) => c.toDataURL())
  for (const mode of ['Third', 'First']) {
    await page.getByText(mode + ' person · V').waitFor()
    const before = await map()
    await page.mouse.move(430, 320)
    await page.mouse.move(mode === 'First' ? 300 : 670, 330, { steps: 4 })
    await page.waitForTimeout(500)
    assert.ok(before !== (await map()), mode + ' person mouse look')
    await page.keyboard.press('v')
  }
  await page.keyboard.press('Escape')
  const stopped = await map()
  await page.mouse.move(350, 330, { steps: 3 })
  await page.waitForTimeout(500)
  assert.ok(stopped === (await map()))
  await page.keyboard.press('m')
  await page.getByRole('dialog', { name: 'Travel' }).waitFor()
  await page.keyboard.press('m')
  await page.getByRole('dialog', { name: 'Travel' }).waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Travel map' }).click()
  await page.getByRole('button', { name: 'Travel to Optic Lab' }).click()
  await page.getByText('E · Enter Optic Lab').waitFor()
  console.log('Camera views, Escape, M toggle and map travel passed')
  const touch = await browser.newPage({ hasTouch: true, viewport: { width: 1024, height: 600 } })
  await touch.route('**/api/land', (r) => r.fulfill({ status: 401, body: '{}' }))
  await touch.goto(local + '/?land')
  const mini = touch.getByRole('button', { name: 'Travel map' })
  for (const viewport of [
    { width: 1024, height: 600 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await touch.setViewportSize(viewport)
    const bounds = await mini.boundingBox()
    const pad = await touch.locator('.gl-pad').boundingBox()
    assert.ok(bounds.y + bounds.height < pad.y)
    await mini.tap()
    await touch.getByRole('button', { name: 'Travel to Thread Club' }).tap()
    await touch.getByText('E · Enter Thread Club').waitFor()
  }
  await touch.close()
  console.log('Touch travel passed in tablet, portrait and landscape views')
  const proxy = 'https://1586425762645549191.discordsays.com'
  await page.route(proxy + '/**', async (r) => {
    if (r.request().method() === 'POST') return r.fallback()
    const url = new URL(r.request().url())
    await r.fulfill({ response: await page.request.get(local + url.pathname + url.search) })
  })
  await page.route('https://discord.com/mock', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<script>
 addEventListener('message',e=>{if(e.origin==='${proxy}' && e.data[0]===0)e.source.postMessage([1,{cmd:'DISPATCH',evt:'READY',nonce:null,data:{v:1,config:{api_endpoint:'test',environment:'test'}}}],e.origin)})
 </script><iframe width="1000" height="600" src="${proxy}/?frame_id=demo&instance_id=test&platform=desktop"></iframe>`,
    }),
  )
  await page.route('**/api/activity', (r) => r.fulfill({ json: { game: 'land' } }))
  await page.goto('https://discord.com/mock')
  const frame = page.frameLocator('iframe')
  await frame.getByLabel('Private player code').fill('ABC123ABC123')
  assert.ok(handshake)
  await frame.getByRole('button', { name: 'Join plaza' }).click()
  await frame.getByText('Online', { exact: true }).waitFor()
  assert.ok(paired)
  assert.deepEqual(errors, [])
  console.log('Discord iframe handshake and private player link passed')
  let tries = 0,
    linked = false
  await page.route('**/api/activity', (r) => {
    assert.equal(r.request().postDataJSON().instance, 'test')
    return r.fulfill({ json: { game: ++tries === 1 ? null : 'velvet' } })
  })
  await page.route('**/api/velvet', (r) => {
    const body = r.request().postDataJSON()
    if (body.activity) return r.fulfill({ json: { oauth: false } })
    if (body.pass === 'ABCDABCD1234') linked = true
    return r.fulfill({ json: { token: 'test', me: { id: 'club' }, signal: {} } })
  })
  await page.reload()
  await frame.getByRole('button', { name: 'Link Discord to play with friends' }).click()
  await frame.getByLabel('Private player code').fill('ABCDABCD1234')
  await frame.getByRole('button', { name: 'Link player' }).click()
  await frame.getByRole('button', { name: 'Create table' }).waitFor()
  assert.equal(await frame.locator('.gl-land').count(), 0)
  assert.ok(linked)
  assert.deepEqual(errors, [])
  console.log('Velvet launched and linked independently in a Discord iframe after a delayed callback')
} finally {
  await browser.close()
  await server.close()
}
