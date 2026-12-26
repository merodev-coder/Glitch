import { useState, useEffect, useRef } from 'react'
import {
  House,
  Trophy,
  Terminal,
  Layers,
  Workflow,
  Activity as Pulse,
  CircleHelp,
  Plus,
  Search,
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  Clock3,
  Trash2,
  RefreshCw,
  Menu,
  X,
  Unplug,
  Check,
  BookOpen,
  Pencil,
  Copy,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import { type Flow } from '../flow'
import { templates } from '../templates'
import { type Page, type Workspace, type Update, icons, names, triggerOf, title, uid } from './model'
import GlassButton from './components/liquid-glass/glass-button'
import Activity from './Activity'
import Rewards from './Rewards'
import Commands from './Commands'
import './dashboard.css'

const links = [
  ['home', 'Overview', House],
  ['features', 'My features', Workflow],
  ['library', 'Command library', Layers],
  ['commands', 'Bot commands', Terminal],
  ['rewards', 'Rewards & shop', Trophy],
  ['activity', 'Activity', Pulse],
  ['help', 'Setup & docs', BookOpen],
] as const
type Props = {
  page: Page
  data: Workspace
  open: (page: Page, flow?: Flow) => void
  update: (change: Update) => Promise<void>
  refresh: () => Promise<void>
  onTheme: (id: string) => void
  signOut?: () => void
}
function matches(f: Flow, needle: string) {
  const t = triggerOf(f)
  return [f.name, title(t), names[t.type], t.data.description]
    .join(' ')
    .toLowerCase()
    .includes(needle.toLowerCase().trim())
}
export default function Dashboard({ page, data, open, update, refresh, onTheme, signOut }: Props) {
  const { bot, flows } = data
  const [mobile, menu] = useState(false)
  const [collapsed, collapse] = useState(false)
  const [query, search] = useState('')
  const [message, report] = useState('')
  const [busy, pending] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const edit = (f: Flow) => open('builder', f)
  const useTemplate = (f: Flow) => edit({ ...f, id: uid(), enabled: true })
  const library = page === 'library'
  const home = page === 'home'
  const saved = page === 'features'
  const label = links.find((l) => l[0] === page)?.[1]
  function go(p: Page) {
    menu(false)
    open(p)
  }
  useEffect(() => {
    search('')
    report('')
    window.scrollTo(0, 0)
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!box.current) open('home')
        requestAnimationFrame(() => box.current?.focus())
      }
      if (e.key === 'Escape') {
        search('')
        menu(false)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [page])
  async function action(change?: Update) {
    pending(true)
    report('')
    try {
      if (change) await update(change)
      else await refresh()
    } catch (e) {
      report((e as Error).message)
    } finally {
      pending(false)
    }
  }
  const list = (library ? templates : saved ? flows : [...flows, ...templates]).filter((f) =>
    matches(f, query),
  )
  function quick(f: Flow) {
    const t = triggerOf(f),
      Icon = icons[t.type]
    return (
      <button
        className="shortcut"
        key={f.id}
        onClick={() => (templates.includes(f) ? useTemplate(f) : edit(f))}
      >
        <Icon />
        {title(t)}
        <ChevronRight />
      </button>
    )
  }
  return (
    <div className={'dashboard ' + (collapsed ? 'collapsed ' : '') + (mobile ? 'mobile-open' : '')}>
      {mobile && <button className="scrim" aria-label="Close menu" onClick={() => menu(false)} />}
      <aside className="sidebar">
        <div className="row spread brand">
          <button onClick={() => go('site')} className="row">
            <img width="34" alt="" src="/avatar.png" /> Glitch
          </button>
          <button
            className="icon"
            title="Collapse sidebar"
            onClick={() => {
              menu(false)
              collapse(true)
            }}
          >
            <PanelLeftClose />
          </button>
        </div>
        <button className="server row" onClick={() => go('help')}>
          <span className={'dot ' + (bot.connected ? 'online' : '')} />
          <span>{bot.server}</span>
          <ChevronDown />
        </button>
        <nav>
          {links.map(([p, text, Icon], i) => (
            <div key={p}>
              {i === 1 && <small>Build</small>}
              {i === 3 && <small>Manage</small>}
              <button aria-current={p === page ? 'page' : undefined} onClick={() => go(p)}>
                <Icon />
                {text}
                {p === 'features' && <small>{flows.length}</small>}
              </button>
            </div>
          ))}
        </nav>
        <div className="grow" />
        {signOut && (
          <button className="btn" onClick={signOut}>
            Sign out
          </button>
        )}
        {signOut && (
          <a
            className="btn"
            href={bot.discord || 'https://discord.com/app'}
            target="_blank"
            rel="noreferrer"
          >
            Open Discord <ArrowUpRight />
          </a>
        )}
        <button className="row connect" onClick={() => go('help')}>
          {bot.connected ? <Check /> : <Unplug />}
          {bot.connected ? 'Discord connected' : 'Connect Discord'}
          <ChevronRight />
        </button>
      </aside>
      <div className="workarea">
        <header className="row topbar">
          <button className="icon expand" aria-label="Expand sidebar" onClick={() => collapse(false)}>
            <PanelLeftOpen />
          </button>
          <button className="icon hamburger" aria-label="Open menu" onClick={() => menu(true)}>
            <Menu />
          </button>
          <span>{label}</span>
          <div className="grow" />
          <button className="icon" disabled={busy} title="Refresh workspace" onClick={() => action()}>
            <RefreshCw />
          </button>
          <button className="icon" title="Setup & docs" onClick={() => go('help')}>
            <CircleHelp />
          </button>
          <GlassButton
            size="sm"
            icon={<Plus size={15} />}
            iconPosition="start"
            className="new-feature"
            onClick={() => go('builder')}
          >
            New feature
          </GlassButton>
        </header>
        <main>
          {(message || bot.error) && (
            <div role="alert" className="notice">
              {message || bot.error}
            </div>
          )}
          {page === 'commands' ? (
            <Commands bot={bot} toggle={(toggle, enabled) => action({ toggle, enabled })} busy={busy} />
          ) : page === 'rewards' ? (
            <Rewards onTheme={onTheme} />
          ) : page === 'activity' ? (
            <Activity data={data} />
          ) : page === 'help' ? (
            <Guide
              bot={bot}
              retry={() => action({ retry: true })}
              busy={busy}
              demo={() => useTemplate(templates[0])}
            />
          ) : (
            <>
              <div className={home ? 'home-title' : ''}>
                {home && <img src="/avatar.png" alt="" width="62" />}
                <h1>
                  {home
                    ? flows.length
                      ? 'Pick up where you left off.'
                      : 'What will you build?'
                    : label}
                </h1>
                {!home && (
                  <p>
                    {library
                      ? 'Choose a free template. Customize and test it before saving.'
                      : 'Edit a workflow or switch it on and off for your server.'}
                  </p>
                )}
              </div>
              <div className="row finder">
                <Search />
                <input
                  type="search"
                  ref={box}
                  value={query}
                  aria-label="Search features"
                  onChange={(e) => search(e.target.value)}
                  placeholder={
                    home
                      ? 'Search features and commands…'
                      : library
                        ? 'Search the library…'
                        : 'Search your features…'
                  }
                />
                {query ? (
                  <button className="icon" title="Clear" onClick={() => search('')}>
                    <X />
                  </button>
                ) : (
                  <kbd>Ctrl K</kbd>
                )}
              </div>
              {home && !query ? (
                <>
                  <div className="quick">
                    <section>
                      <button onClick={() => go('features')}>
                        My features <ChevronRight />
                      </button>
                      <button className="shortcut create" onClick={() => go('builder')}>
                        <Plus />
                        Create a feature
                      </button>
                      {flows.slice(0, 2).map(quick)}
                    </section>
                    <section>
                      <button onClick={() => go('library')}>
                        Command library <ChevronRight />
                      </button>
                      {templates.slice(0, 3).map(quick)}
                    </section>
                    <section>
                      <span>
                        <Clock3 />
                        Recently edited
                      </span>
                      {flows.length ? (
                        flows.slice(0, 3).map(quick)
                      ) : (
                        <p>Saved workflows will appear here.</p>
                      )}
                    </section>
                  </div>
                  <Activity data={data} more={() => go('activity')} />
                </>
              ) : (
                <>
                  {!list.length && (
                    <div className="empty">
                      <Workflow />
                      <h2>{query ? 'No matches' : 'Your first feature starts here'}</h2>
                      <button className="btn" onClick={() => (query ? search('') : go('library'))}>
                        {query ? 'Clear search' : 'Browse templates'}
                      </button>
                    </div>
                  )}
                  <div className="catalog">
                    {list.map((f) => {
                      const t = triggerOf(f),
                        Icon = icons[t.type],
                        template = templates.includes(f)
                      return (
                        <article className="panel" key={f.id}>
                          <div className="row">
                            <i className={'tile ' + (t.type === 'command' ? '' : 'peach')}>
                              <Icon />
                            </i>
                            <h3>{title(t)}</h3>
                            <div className="grow" />
                            {!template && (
                              <label className="row toggle">
                                <input
                                  aria-label={'Enable ' + title(t)}
                                  type="checkbox"
                                  checked={f.enabled}
                                  disabled={busy}
                                  onChange={() => action({ flow: { ...f, enabled: !f.enabled } })}
                                />
                                {f.enabled ? 'On' : 'Off'}
                              </label>
                            )}
                          </div>
                          <p>{template ? t.data.description || f.name : f.name}</p>
                          <div className="row">
                            <small>{f.nodes.length} blocks</small>
                            <div className="grow" />
                            {!template && (
                              <>
                                <button
                                  className="icon"
                                  title="Duplicate"
                                  onClick={() =>
                                    edit({
                                      ...f,
                                      id: uid(),
                                      name: f.name + ' copy',
                                      enabled: false,
                                      nodes: f.nodes.map((n) =>
                                        n === t && n.data.name
                                          ? {
                                              ...n,
                                              data: {
                                                ...n.data,
                                                name: n.data.name.slice(0, 27) + '-copy',
                                              },
                                            }
                                          : n,
                                      ),
                                    })
                                  }
                                >
                                  <Copy />
                                </button>
                                <button
                                  className="icon"
                                  disabled={busy}
                                  title="Delete feature"
                                  onClick={() => {
                                    if (
                                      confirm('Delete ' + f.name + ' from your workspace and Discord?')
                                    )
                                      action({ remove: f.id })
                                  }}
                                >
                                  <Trash2 />
                                </button>
                              </>
                            )}
                            <button
                              className="btn"
                              onClick={() => (template ? useTemplate(f) : edit(f))}
                            >
                              {template ? (
                                <>
                                  Use template
                                  <ArrowUpRight />
                                </>
                              ) : (
                                <>
                                  <Pencil />
                                  Edit
                                </>
                              )}
                            </button>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function Guide({
  bot,
  retry,
  busy,
  demo,
}: {
  bot: Workspace['bot']
  retry: () => void
  busy: boolean
  demo: () => void
}) {
  return (
    <div className="guide">
      <h1>Set up Glitch</h1>
      <p>All features are free. This local workspace manages one Discord server.</p>
      <section className="panel">
        <h2>Try a suggestion box</h2>
        <p>
          Open the template and select Test. Enter an idea to see the channel post, two votes and the
          private reply. Testing never sends messages.
        </p>
        <button className="btn" onClick={demo}>
          Try /suggest <ArrowUpRight />
        </button>
      </section>
      <h2>Connect your server</h2>
      <p>
        Set up Supabase and Discord first. Follow the{' '}
        <a
          href="https://github.com/merodev-coder/Glitch#discord-sign-in-and-online-storage"
          target="_blank"
          rel="noreferrer"
        >
          owner setup guide
        </a>{' '}
        for the database and login settings.
      </p>
      <ol>
        <li>
          Create a bot in the{' '}
          <a href="https://discord.com/developers/applications" target="_blank" rel="noreferrer">
            Discord Developer Portal
          </a>
          . On the Bot page, enable Server Members Intent. Leave the interactions endpoint empty.
        </li>
        <li>
          Copy <code>.env.example</code> to <code>.env</code> in your project. Set{' '}
          <code>DISCORD_TOKEN</code> and <code>DISCORD_GUILD_ID</code>. Get the server ID by enabling
          Developer Mode in Discord and right-clicking your server. Keep the token private.
        </li>
        <li>
          Restart with <code>npm start</code> and refresh. Invite Glitch below if it hasn’t joined yet.
          Keep this process running while you use the bot.
        </li>
        <li>
          Check channel names and permissions in each enabled feature, especially private reports. Saving
          an enabled feature publishes it to the connected server.
        </li>
      </ol>
      <div className="row wrap">
        {bot.invite && (
          <a className="btn primary" href={bot.invite} target="_blank" rel="noreferrer">
            Add to Discord <ArrowUpRight />
          </a>
        )}
        <button className="btn" disabled={busy} onClick={retry}>
          Retry sync
        </button>
        <small>{bot.connected ? 'Connected to ' + bot.server : 'Waiting for Discord'}</small>
      </div>
      <h2>Build a feature</h2>
      <p>
        Choose New feature, pick a trigger, then use + to connect actions. To collect an answer, choose
        Required or Optional under Text input. Give the input a name and click its variable in a message
        to insert the answer.
      </p>
      <p>
        Use Condition for a Yes or No path. Click a line to disconnect it, then drag between dots to
        reconnect. Test both paths before saving.
      </p>
    </div>
  )
}
