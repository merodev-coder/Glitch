import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync, rmdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { storage, type Store } from './storage.ts'
import { templates } from './templates.ts'

const env = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_example',
  DISCORD_GUILD_ID: '121234567891112233',
}
const example: Store = { revision: 1, flows: [templates[0]], runs: [] }

test('workspace storage', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'glitch-storage-'))
  const file = join(dir, 'workspace.json')
  t.after(() => {
    rmSync(file, { force: true })
    rmSync(file + '.tmp', { force: true })
    rmdirSync(dir)
  })

  await t.test('remote storage is scoped and checks versions even for run history', async () => {
    let row: { etag: string; payload: Store } | undefined
    const http: typeof fetch = async (input, init) => {
      const url = new URL(String(input))
      assert.equal(url.origin + url.pathname, env.SUPABASE_URL + '/rest/v1/glitch_workspaces')
      assert.equal(new Headers(init?.headers).get('apikey'), env.SUPABASE_SECRET_KEY)
      assert.equal(init?.redirect, 'error')
      if (init?.method !== 'POST')
        assert.equal(url.searchParams.get('guild_id'), 'eq.' + env.DISCORD_GUILD_ID)
      if (init?.method === 'GET') return Response.json(row ? [row] : [])
      const body = JSON.parse(String(init?.body))
      if (init?.method === 'POST') assert.equal(body.guild_id, env.DISCORD_GUILD_ID)
      else {
        assert.equal(init?.method, 'PATCH')
        if (url.searchParams.get('etag') !== 'eq.' + row?.etag) return Response.json([])
      }
      row = { etag: body.etag, payload: body.payload }
      return Response.json([{ etag: body.etag }])
    }
    const created = await storage(dir, env, http)
    assert.deepEqual(created.initial, { revision: 0, flows: [], runs: [] })
    await created.save(example)
    const stale = await storage(dir, env, http)
    assert.deepEqual(stale.initial, example)
    const updated = { ...example, runs: [{ id: templates[0].id, at: Date.now(), ok: true }] }
    await created.save(updated)
    await assert.rejects(stale.save(example), /Cloud workspace changed/)
    assert.deepEqual((await storage(dir, env, http)).initial, updated)
  })

  await t.test('offline workspace round-trips and validates before overwriting', async () => {
    const disk = await storage(dir, {})
    await disk.save(example)
    await assert.rejects(
      disk.save({ ...example, flows: [{ ...templates[0], nodes: [] }] }),
      /Invalid workspace/,
    )
    assert.deepEqual((await storage(dir, {})).initial, example)
  })

  await t.test('partial settings, remote errors and invalid rows never switch to disk', async () => {
    for (const partial of [
      { SUPABASE_URL: env.SUPABASE_URL },
      { SUPABASE_PUBLISHABLE_KEY: 'present' },
      { ...env, DISCORD_GUILD_ID: 'missing' },
      { ...env, SUPABASE_URL: 'http://example.supabase.co' },
    ]) {
      await assert.rejects(storage(dir, partial), /Cloud workspaces require/)
    }
    await assert.rejects(
      storage(dir, env, async () => new Response(null, { status: 403 })),
      /403/,
    )
    await assert.rejects(
      storage(dir, env, async () => Response.json([{ payload: null }])),
      /Invalid workspace/,
    )
  })

  await t.test('no existing workspace is uploaded if a guild has no row', async () => {
    const methods: string[] = []
    await assert.rejects(
      storage(dir, env, async (_, init) => {
        methods.push(String(init?.method))
        return Response.json([])
      }),
      /migrate/,
    )
    assert.deepEqual(methods, ['GET'])
  })
  writeFileSync(file, '{')
  await assert.rejects(storage(dir, {}), SyntaxError)
})
