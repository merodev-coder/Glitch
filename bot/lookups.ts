import { check, Feedback, str, text, timestamp, type Command } from './core.ts'

// Public metadata only. Each handler constructs its own fixed HTTPS destination.
async function lookup<T>(url: string): Promise<T> {
  try {
    const res = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
      headers: { 'User-Agent': 'Glitch-Discord', Accept: 'application/json' },
    })
    if (!res.ok || !res.body) {
      await res.body?.cancel()
      throw new Feedback(
        res.status === 404 ? 'No matching result.' : 'That service is busy. Try again later.',
      )
    }
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let bytes = 0
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.length
      if (bytes > 1500000) {
        await reader.cancel()
        throw new Feedback('The result was too large.')
      }
      chunks.push(value)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch (e) {
    if (e instanceof Feedback) throw e
    throw new Feedback('The lookup did not finish. Try again in a moment.')
  }
}
type Repo = { full_name: string; language: string | null; stargazers_count: number; pushed_at: string }
type Pokemon = {
  name: string
  types: { type: { name: string } }[]
  stats: { stat: { name: string }; base_stat: number }[]
}
type Track = { trackName: string; artistName: string; collectionName: string }

async function pet(kind: 'cat' | 'dog' | 'pug') {
  const cat = kind === 'cat'
  const src = cat
    ? (await lookup<{ url: string }[]>('https://api.thecatapi.com/v1/images/search?limit=1'))[0]?.url
    : (
        await lookup<{ message: string }>(
          kind === 'pug'
            ? 'https://dog.ceo/api/breed/pug/images/random'
            : 'https://dog.ceo/api/breeds/image/random',
        )
      ).message
  const host = cat ? 'cdn2.thecatapi.com' : 'images.dog.ceo'
  check(
    src?.startsWith('https://' + host + '/') && new URL(src).hostname === host,
    'No picture available right now.',
  )
  return { embeds: [{ image: { url: src }, footer: { text: cat ? 'The Cat API' : 'Dog CEO' } }] }
}

export const lookups = {
  cat: { publish: true, run: () => pet('cat') },
  dog: { publish: true, run: () => pet('dog') },
  pug: { publish: true, run: () => pet('pug') },
  github: {
    options: [str('repo', 'Project name or owner/project', 140)],
    async run(i) {
      const query = text(i, 'repo')
      check(
        /^(?:[\w-]+\/)?[\w.-]+$/.test(query) && !['.', '..'].includes(query.split('/').at(-1)!),
        'Enter a repository name or owner/project.',
      )
      const repo = query.includes('/')
        ? await lookup<Repo>('https://api.github.com/repos/' + query)
        : (
            await lookup<{ items: Repo[] }>(
              'https://api.github.com/search/repositories?per_page=1&q=' +
                encodeURIComponent(query + ' in:name'),
            )
          ).items[0]
      check(repo && /^[\w-]+\/[\w.-]+$/.test(repo.full_name), 'No public repository matched.')
      return (
        '**' +
        repo.full_name +
        '** · ' +
        (repo.language || 'No language') +
        ' · ' +
        repo.stargazers_count +
        ' stars · Last push ' +
        timestamp(Date.parse(repo.pushed_at)) +
        '\n<https://github.com/' +
        repo.full_name +
        '>'
      )
    },
  },
  itunes: {
    options: [str('song', 'Track title and optional artist')],
    async run(i) {
      const { results } = await lookup<{ results: Track[] }>(
        'https://itunes.apple.com/search?entity=song&limit=1&term=' +
          encodeURIComponent(text(i, 'song')),
      )
      const track = results[0]
      check(track?.trackName, 'No track matched.')
      return [track.trackName, track.artistName, track.collectionName].filter(Boolean).join(' · ')
    },
  },
  pokemon: {
    options: [str('name', 'Species name or Pokédex number', 50)],
    async run(i) {
      const name = text(i, 'name').toLowerCase()
      check(/^[a-z0-9-]+$/.test(name), 'Try a species name like pikachu.')
      const data = await lookup<Pokemon>('https://pokeapi.co/api/v2/pokemon/' + name + '/')
      return (
        '**' +
        data.name +
        '** · ' +
        data.types.map((t) => t.type.name).join(' / ') +
        '\n' +
        data.stats.map((s) => s.stat.name + ' ' + s.base_stat).join(' · ')
      )
    },
  },
  space: {
    async run() {
      const data = await lookup<{
        latitude: number
        longitude: number
        altitude: number
        timestamp: number
      }>('https://api.wheretheiss.at/v1/satellites/25544')
      return (
        '**ISS** · ' +
        data.latitude.toFixed(3) +
        '°, ' +
        data.longitude.toFixed(3) +
        '° · ' +
        data.altitude.toFixed(1) +
        ' km altitude · <t:' +
        Math.floor(data.timestamp) +
        ':R>'
      )
    },
  },
} satisfies Record<string, Command>
