import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'
const server = await preview({ preview: { host: '127.0.0.1', port: 42848, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(20000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/api/land', (r) => r.fulfill({ status: 401, body: '{}' }))
  await page.goto('http://127.0.0.1:42848/?land')
  const button = (s) => page.getByRole('button', { name: s, exact: true }).click()

  const go = async (name) => {
    await button('Games')
    assert.equal(await page.locator('.gl-window .gl-option').count(), 3)
    await page.locator('.gl-option').filter({ hasText: name }).first().click()
  }
  await go('Race Island')
  for (const name of ['Palm Bay', 'Ember Pass', 'Frostline', 'Nova Nights']) {
    await page.locator('.race-routes button').filter({ hasText: name }).click()
    await button('Start race')
    await page.locator('.arena-bar').getByText(name, { exact: true }).waitFor()
    await page.keyboard.down('w')
    await page.waitForFunction(() => Number(document.querySelector('.race-speed b')?.textContent) > 20)
    await page.keyboard.up('w')
    await page.keyboard.press('p')
    await button('Tracks')
    console.log(name, 'accelerated and paused')
  }
  await button('← Plaza')
  await go('Eight Ball')
  await button('Aim right')
  const angle = page.getByLabel('Cue angle')
  assert.equal(Number((+(await angle.inputValue())).toFixed(1)), 0.1)
  await button('Aim left')
  await page.getByLabel('Shot power').press('ArrowRight')
  assert.equal(await page.getByLabel('Shot power').inputValue(), '91')
  await button('Overhead')
  await button('Break')
  await page.getByText(/Rolling/).waitFor()
  await button('New rack')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.pool-arena canvas').click({ position: { x: 96, y: 176 } })
  assert.ok(+(await angle.inputValue()) > 1)
  await button('← Plaza')
  console.log('Aiming, shot power, overhead view, break and mobile table passed')
  await page.setViewportSize({ width: 1280, height: 720 })
  let balance = 150
  for (const [shop, slot, choice, cost] of [
    ['Thread Club', 'Shirt', 'Cherry', 10],
    ['Blade & Comb', 'Hair', 'Copper', 6],
    ['Optic Lab', 'Watch', 'Steel', 10],
  ]) {
    await button('Travel map')
    await button('Travel to ' + shop)
    await page.getByText('E · Enter ' + shop).waitFor()
    await page.keyboard.press('e')
    await button(slot)
    const option = page.locator('.gl-closet .gl-option').filter({ hasText: choice })
    await option.click()
    await page.locator('.gl-closet .gl-primary').click()
    await option.getByText('Equipped').waitFor()
    balance -= cost
    await page.getByText(balance + ' demo · 0 earned').waitFor()
    await page.keyboard.press('Escape')
    console.log(shop, choice, 'equipped')
  }
  await page.reload()
  await page.locator('.gl-world').waitFor()
  await button('Travel map')
  await button('Travel to Optic Lab')
  await page.getByText('E · Enter Optic Lab').waitFor()
  await page.keyboard.press('e')
  await page.locator('.gl-option').filter({ hasText: 'Steel' }).getByText('Equipped').waitFor()
  await page.getByText(balance + ' demo · 0 earned').waitFor()
  assert.deepEqual(errors, [])
  console.log('Saved guest purchases and balance persisted after reload')
} finally {
  await browser.close()
  await server.close()
}
