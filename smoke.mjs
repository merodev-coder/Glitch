import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync } from 'node:fs'
import assert from 'node:assert/strict'

mkdirSync('.test-artifacts', { recursive: true })
const port = '43819'
const server = spawn(process.execPath, ['server.ts'], {
  env: {
    ...process.env,
    DISCORD_TOKEN: '',
    DISCORD_GUILD_ID: '',
    PORT: port,
    GLITCH_DATA: mkdtempSync('.test-artifacts/workspace-'),
  },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  await once(server.stdout, 'data')
  browser = await chromium.launch({
    channel: process.env.GLITCH_BROWSER || 'chrome',
  })
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 } })
  page.setDefaultTimeout(12000)
  page.setDefaultNavigationTimeout(30000)
  const errors = []
  page.on('dialog', (d) => {
    errors.push(d.type())
    d.accept()
  })
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text())
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const shot = async (name) => {
    await page.waitForTimeout(400)
    await page.screenshot({ path: '.test-artifacts/' + name + '.png' })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.goto('http://127.0.0.1:' + port)
  await page.getByText('Open dashboard').waitFor()
  await page.locator('.signal canvas').waitFor()
  await page.waitForFunction(() => document.querySelector('.signal canvas')?.width > 500)
  await page.getByRole('button', { name: 'Sign in with Discord' }).waitFor()
  await shot('hero')
  const hero = page.locator('.signal')
  const a = await hero.screenshot()
  await page.mouse.move(1190, 500)
  await page.waitForTimeout(350)
  assert.ok(!a.equals(await hero.screenshot()), 'Hood motion should change the scene')
  for (const [id, right] of [
    ['lp-commands', true],
    ['lp-levels', false],
    ['lp-build', true],
  ]) {
    await page.locator('#' + id).evaluate((el) => el.scrollIntoView())
    await page.waitForFunction((expected) => {
      const box = document.querySelector('.signal canvas').getBoundingClientRect()
      return box.x + box.width / 2 > innerWidth / 2 === expected
    }, right)
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.mouse.move(400, 480)
  await page.mouse.wheel(0, 100)
  await page.waitForFunction(
    () => Math.abs(document.querySelector('#lp-demos').getBoundingClientRect().top) < 1,
  )
  for (const name of ['First impressions', 'Community votes']) {
    await click(name)
    const img = page.locator('.chat-window img')
    await img.evaluate((el) => el.decode())
    await click(name === 'First impressions' ? 'Wave' : 'Vote up')
    await page.locator('.chat-reactions [aria-pressed=true]').waitFor()
    if (name === 'Community votes') {
      await click('Vote down')
      assert.equal(await page.locator('.chat-reactions [aria-pressed=true]').count(), 1)
      assert.equal(await page.getByRole('button', { name: 'Vote down' }).innerText(), '3')
    }
  }
  await page.mouse.wheel(0, -100)
  await page.waitForFunction(() => window.scrollY === 0)
  await click('Pause motion')
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(350)
  const b = await hero.screenshot()
  await page.waitForTimeout(250)
  assert.ok(b.equals(await hero.screenshot()), 'Paused canvas should keep its pose')
  await click('Dashboard preview')
  const total = page.locator('#lp-controls output')
  const before = await total.textContent()
  await page.getByRole('switch', { name: 'Rewards' }).click()
  assert.notEqual(await total.textContent(), before)
  await click('Night Shift')
  await shot('tour-dashboard')
  await page.locator('#interval').selectOption('30')
  await click('Lock')
  assert(await page.locator('#interval').isDisabled())
  await click('Unlock')
  assert.match(await page.locator('#lp-guard .status').innerText(), /30 seconds/)
  await click('Rock')
  assert.match(await page.locator('.arena').innerText(), /Rock/)
  for (const id of ['lp-controls','lp-guard','lp-game','lp-free']) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('#'+id).evaluate(el => el.scrollIntoView({behavior:'instant'}))
    await shot(id+'-mobile')
  }
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.locator('#lp-nav').getByText('Commands').click()
  await click('Next commands')
  await click('Previous commands')
  await page.getByLabel('Search commands', { exact: true }).fill('/daily')
  await page.locator('.spec h3').getByText('/daily', { exact: true }).waitFor()
  await page.getByLabel('Search commands', { exact: true }).fill('zzzqqq')
  await click('Clear filters')
  await click('Moderation')
  await shot('commands-preview')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => window.scrollTo(0, 0))
  await shot('hero-phone')
  await click('Open navigation')
  await page.locator('#lp-nav').getByText('Rewards').click()
  await page.getByLabel('Preview a level').press('End')
  await page.getByText('Level 20', { exact: true }).waitFor()
  await click('Test command')
  await click('Show template')
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.evaluate(() => window.scrollTo(0, 0))
  console.log(
    'Flight, pause, navigation, search, command paging, theme preview and suggestion UI passed',
  )
  await click('Open dashboard')
  await page.getByText('What will you build?').waitFor()
  await shot('home')
  await click('/suggest')
  await page.locator('.block').first().waitFor()
  await shot('builder')
  await click('Test')
  await page.getByText('Weekly tournament on Friday?', { exact: false }).last().waitFor()
  await shot('test')
  await click('Save')
  await page.getByText('Saved', { exact: true }).waitFor()
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 })
  await click('Open dashboard')
  await page.getByText('Pick up where you left off.').waitFor()
  await click('New feature')
  await page.getByPlaceholder('suggest', { exact: true }).fill('hello')
  await page.locator('.setup-example').getByText('/hello').waitFor()
  await page.locator('#import-help').waitFor()
  await page.getByRole('button', { name: /^User menu/ }).click()
  await page.locator('.setup-example').getByText(/Say hello/).waitFor()
  await page.getByRole('button', { name: /^Message menu/ }).click()
  await page.locator('.setup-example').getByText(/Flag for review/).waitFor()
  await page.getByRole('button', { name: /^Slash command/ }).click()
  await shot('setup-help')
  await page.getByPlaceholder('Send your idea to the team').fill('Send a greeting')
  await click('Start building')
  await page.getByLabel('Text input').selectOption('required')
  await page.getByPlaceholder('text', { exact: true }).fill('name')
  await click('+ Add input')
  await page.getByLabel('Input name', { exact: true }).last().fill('day')
  await page.getByTitle('Add after /hello · then').click()
  await click('Reply')
  await page.locator('#composer').fill('Hi ')
  await click('{user}')
  assert.equal(await page.locator('#composer').inputValue(), 'Hi {user}')
  await click('{option.name}')
  await click('{option.day}')
  await click('Test')
  await page.getByLabel('Test name').fill('TestName')
  await page.getByLabel('Test day').fill('Monday')
  await page.locator('.sim-content').getByText('TestNameMonday', { exact: false }).waitFor()
  await click('Edit')
  await shot('compose')
  await click('Save')
  await page.getByText('Saved', { exact: true }).waitFor()
  const event = page.waitForEvent('download')
  await page.getByTitle('Export feature').click()
  const download = await event
  await page.getByTitle('Back to features').click()
  await click('New feature')
  await page.locator('input[type=file]').setInputFiles(await download.path())
  await page.getByText('Off', { exact: true }).waitFor()
  await page.getByLabel('Name', { exact: true }).fill('imported')
  await click('Insert Send to a channel')
  await page.locator('#composer').fill('Copied feature')
  await click('Save')
  await page.getByText('Saved', { exact: true }).waitFor()
  await page.getByTitle('Back to features').click()
  await click('New feature')
  await page.getByRole('button', { name: /^Event/ }).click()
  await click('Start building')
  await click('Insert Send to a channel')
  await page.locator('#composer').fill('Welcome {user}!')
  await click('Insert Give a role')
  await page.getByLabel('Role ID').fill('123456789012345678')
  await page.getByTitle('Add after Give a role · fail').click()
  await click('DM the member')
  await page.locator('#composer').fill('Please ask staff for a role.')
  await click('Test')
  await page.getByLabel('Simulate a failed action').selectOption('1')
  await page.locator('.sim-content').getByText('Please ask staff for a role.').waitFor()
  await shot('welcome')
  await click('Save')
  await page.getByText('Saved', { exact: true }).waitFor()
  await page.getByTitle('Back to features').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('mobile')
  await click('Open menu')
  await page.locator('nav').getByText('Command library').click()
  await page.getByRole('searchbox').fill('faq')
  await click('Use template')
  await page.locator('.block').first().waitFor()
  await shot('branch')
  await click('Test')
  await page.locator('.sim-content').getByText('Looking for a game?', { exact: false }).waitFor()
  await page.getByLabel('Test question').fill('Help')
  await page.locator('.sim-content').getByText('Ask the team', { exact: false }).waitFor()
  await shot('mobile-test')
  assert.deepEqual(errors, [])
  console.log('Desktop and mobile workflows passed')
} finally {
  server.kill()
  await browser?.close()
}
