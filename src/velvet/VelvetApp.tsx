import { useEffect, useRef, useState } from 'react'
import { embedded, gameClient } from '../game-client'
import type { SignalReply, Action } from '../../signal'
import { readPrefs } from '../land/Settings'
import Velvet from './Velvet'

type Join = { token: string; me: { id: string }; access?: string; signal: SignalReply }
const { api, connect } = gameClient<Join>('velvet')
export default function Club() {
  const [prefs] = useState(readPrefs)
  const [session, joined] = useState<Join>()
  const [reply, show] = useState<SignalReply>()
  const [pair, link] = useState(false)
  const [error, report] = useState('')
  const [busy, setBusy] = useState(false)
  const [key, reset] = useState(0)
  const queued = useRef<Action | undefined>(undefined)
  const version = useRef(0)
  function accept(s: Join) {
    queued.current = undefined
    joined(s)
    show(s.signal)
    link(false)
    report('')
  }
  useEffect(() => {
    document.title = 'Velvet Signal · Glitch'
    const attempt = ++version.current
    void connect().then(
      (s) => {
        if (version.current === attempt) accept(s)
      },
      () => {},
    )
    return () => {
      version.current++
    }
  }, [])
  useEffect(() => {
    if (!session) return
    let alive = true,
      timer = 0
    const { token, me } = session
    async function tick() {
      const signal = queued.current
      queued.current = undefined
      try {
        const next = await api<{ signal: SignalReply }>({ token, signal })
        if (alive) {
          show(next.signal)
          report('')
        }
      } catch (e) {
        if (!alive) return
        if (e instanceof Error && e.message === '401') {
          try {
            const restored = await connect({ resume: me.id, token })
            if (alive) accept(restored)
          } catch {
            if (alive) {
              joined(undefined)
              show(undefined)
              report('Reconnect your Discord player to resume.')
            }
          }
          return
        }
        report(signal ? 'Move interrupted. Check the table before retrying.' : 'Reconnecting…')
      }
      if (alive) timer = window.setTimeout(tick, document.hidden ? 4000 : 700)
    }
    timer = window.setTimeout(tick, 250)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [session])
  async function login(pass: string) {
    if (busy) return
    version.current++
    setBusy(true)
    try {
      accept(await api({ join: true, pass }))
    } catch {
      report('Unable to link. Use a fresh code from /velvet link:True.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Velvet
        key={key}
        p={prefs}
        online={!!session}
        reply={reply}
        send={(a) => {
          queued.current = a
        }}
        link={() => {
          if (!embedded) {
            sessionStorage.removeItem('returnLand')
            sessionStorage.setItem('returnVelvet', '1')
            location.assign('/auth/discord')
          } else {
            report('')
            link(true)
          }
        }}
        exit={() => {
          if (reply?.room) {
            queued.current = { kind: 'leave' }
            return
          }
          reset((k) => k + 1)
        }}
      />
      {pair ? (
        <div className="vs vs-link">
          <div className="vs-veil">
            <section role="dialog" aria-label="Link Velvet Signal">
              <h2>Link Velvet Signal</h2>
              <p>
                Run <b>/velvet link:True</b> in Discord. Enter your private player code here within two
                minutes. Keep it private.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void login(String(new FormData(e.currentTarget).get('pass')).trim())
                }}
              >
                <input
                  autoComplete="off"
                  aria-label="Private player code"
                  name="pass"
                  placeholder="Private player code"
                  required
                  maxLength={12}
                  pattern="[a-fA-F0-9]{12}"
                />
                <button className="vs-go" disabled={busy}>
                  Link player
                </button>
              </form>
              {error && <p role="alert">{error}</p>}
              <button
                disabled={busy}
                onClick={() => {
                  link(false)
                  report('')
                }}
              >
                Cancel
              </button>
            </section>
          </div>
        </div>
      ) : (
        error && (
          <div className="vs-error" role="alert">
            {error}
          </div>
        )
      )}
    </>
  )
}
