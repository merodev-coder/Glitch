import { useState } from 'react'
import { Check, Copy, Search } from 'lucide-react'
import { directory, categories, isDisabled } from '../directory'
import { useCopyFeedback } from './components/use-copy-feedback'
import type { Bot } from './model'
import './commands.css'
export default function Commands({
  bot,
  toggle,
  busy,
}: {
  bot: Bot
  toggle: (key: string, enabled: boolean) => void
  busy: boolean
}) {
  const [filter, category] = useState('All')
  const [query, search] = useState('')
  const { state, activeKey, copy } = useCopyFeedback()
  const disabled = bot.disabled || []
  const results = directory.filter(
    (e) =>
      (filter === 'All' || filter === e.category) &&
      [e.name, e.description, e.category]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim().replace(/^\//, '')),
  )
  return (
    <section className="directory">
      <h1>Bot commands</h1>
      <p>Choose which commands your members can use. Discord permissions still apply.</p>
      <details className="service-help">
        <summary>Set up tickets, giveaways and custom replies</summary>
        <h3>Private support</h3>
        <p>
          Run <code>/ticket setup</code> in your help channel. Pick a responder or leave it blank for the
          server owner. Members use <code>/ticket open</code> and describe the problem inside the private
          thread. Thread moderators can also read it. Use <code>/ticket close</code> inside the thread to
          archive it.
        </p>
        <h3>Giveaways</h3>
        <p>
          With Manage Messages, run <code>/giveaway create prize:Game key</code>. Members click Enter giveaway
          once. Only the host can use <code>/giveaway draw</code> to pick a random winner. Draw within 30
          days. Check <code>/giveaway status</code> in the same channel.
        </p>
        <h3>Server replies</h3>
        <p>
          With Manage Server, try <code>/configure set name:guide response:Welcome to {'{server}'}!</code> and
          then <code>/guide</code>. Pick another name like <code>hours</code> and members can use{' '}
          <code>/custom name:hours</code>. For a new slash command with its own actions, choose New feature.
        </p>
      </details>
      {!bot.ready && <p className="notice">Redis is offline. Connect it to save command settings.</p>}
      <div className="finder row">
        <Search />
        <input
          type="search"
          placeholder={'Search ' + directory.length + ' commands…'}
          value={query}
          aria-label="Search built-in commands"
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="row wrap filters">
        {['All', ...categories].map((c) => (
          <button className="btn" key={c} aria-pressed={filter === c} onClick={() => category(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="row spread results">
        <small>{results.length} results</small>
        {!['All', 'Controls'].includes(filter) && (
          <label className="toggle row">
            Enable category
            <input
              type="checkbox"
              disabled={busy || !bot.ready}
              checked={!disabled.includes('module:' + filter)}
              onChange={(e) => toggle('module:' + filter, e.target.checked)}
            />
          </label>
        )}
      </div>
      {results.map((e) => {
        const name = bot.labels?.[e.name] || '/' + e.name
        const copyState = activeKey === name ? state : 'idle'
        return (
          <div className="row command-item" key={name}>
            <div className="grow">
              <div className="row wrap">
                <strong>{name}</strong>
                <small>{e.category}</small>
              </div>
              <p>{e.description}</p>
              {e.usage && e.usage !== '/' + e.name && <code>{e.usage.replace('/' + e.name, name)}</code>}
            </div>
            <button className="icon" title={'Copy ' + name} onClick={() => copy(name, name)}>
              {copyState === 'copied' ? <Check /> : copyState === 'error' ? 'Retry' : <Copy />}
            </button>
            {e.category !== 'Controls' ? (
              <label className="toggle row">
                <input
                  aria-label={'Enable ' + name}
                  type="checkbox"
                  disabled={!bot.ready || busy || disabled.includes('module:' + e.category)}
                  checked={!isDisabled(e.name, disabled)}
                  onChange={(ev) => toggle(e.name, ev.target.checked)}
                />
              </label>
            ) : (
              <small>Core</small>
            )}
          </div>
        )
      })}
      {!results.length && <p>No commands match. Try a different category or search.</p>}
    </section>
  )
}
