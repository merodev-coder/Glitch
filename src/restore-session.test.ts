import assert from 'node:assert/strict'
import test from 'node:test'
import { restoreSession } from './restore-session.ts'

test('restores the saved session after an offline browser, cold server and delayed Discord', async () => {
  const me = { authenticated: true, owner: false, id: '42', configured: true }
  let count = 0
  const request: typeof fetch = async (url, options) => {
    assert.equal(url, '/api/session')
    assert.equal(options?.cache, 'no-store')
    count++
    if (count === 1) throw TypeError()
    if (count === 2) return new Response('', { status: 502 })
    if (count < 6) return new Response('', { status: 503 })
    return Response.json(me)
  }
  assert.deepEqual(await restoreSession(new AbortController().signal, request, async () => {}), me)
  assert.equal(count, 6)
})

test('honors logout immediately and bounds unavailable-session retries', async () => {
  const signal = new AbortController().signal
  const guest = { authenticated: false, owner: false, configured: true }
  assert.deepEqual(
    await restoreSession(
      signal,
      async () => Response.json(guest),
      async () => assert.fail(),
    ),
    guest,
  )
  for (const status of [403, 429, 503]) {
    let count = 0
    await assert.rejects(
      restoreSession(
        signal,
        async () => {
          count++
          return new Response('', { status })
        },
        async () => {},
      ),
    )
    assert.equal(count, status === 503 ? 9 : 1)
  }
})
