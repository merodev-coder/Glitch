import { useRef } from 'react'
import { Bold, Italic, Underline, Strikethrough, Braces, Trash2 } from 'lucide-react'
import { icons, names, triggers, memberEvent, type Bot } from './model'
import { extraInputs, type Block } from '../flow'

type Props = {
  block: Block
  start: Block
  bot: Bot
  edit: (data: Block['data']) => void
  remove: () => void
}
export default function Inspector({ block, start, bot, edit, remove }: Props) {
  const { data: d, type } = block
  const Icon = icons[type]
  const event = memberEvent(start.type)
  const input = start.type === 'command' && start.data.input !== 'none'
  const variable = 'option.' + (start.data.inputName || 'text')
  const extras = extraInputs(start)
  const variables = [
    'user',
    'user.name',
    'server',
    ...(!event ? ['channel'] : []),
    ...(input ? [variable, ...extras.map((o) => 'option.' + o.name)] : []),
    ...(start.type.endsWith('Menu') ? ['target'] : []),
  ]
  const area = useRef<HTMLTextAreaElement>(null)
  const set = (key: string, value: string) => {
    if (key === 'input' && value === 'none' && extras.length) {
      if (!confirm('Remove the additional text inputs?')) return
      edit({ ...d, input: 'none', extraInputs: '[]' })
    } else edit({ ...d, [key]: value })
  }
  const updateExtra = (i: number, patch: Partial<(typeof extras)[number]>) =>
    set('extraInputs', JSON.stringify(extras.map((v, index) => (index === i ? { ...v, ...patch } : v))))
  function insert(value: string, wrap = false) {
    const el = area.current!
    const { selectionStart: a, selectionEnd: b, value: message } = el
    const text = wrap ? value + message.slice(a, b) + value : value
    if (message.length - b + a + text.length > 2000) return
    set('message', message.slice(0, a) + text + message.slice(b))
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(a + value.length, wrap ? b + value.length : a + value.length)
    })
  }
  function field(label: string, key: string, placeholder = '', limit = 100) {
    return (
      <label className="field">
        {label}
        <input
          maxLength={limit}
          value={d[key] || ''}
          onChange={(e) => set(key, e.target.value)}
          placeholder={placeholder}
        />
      </label>
    )
  }
  function choice(label: string, key: string, items: string[][]) {
    return (
      <label className="field">
        {label}
        <select value={d[key]} onChange={(e) => set(key, e.target.value)}>
          {items.map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <>
      <h3 className="row">
        <Icon />
        {names[type]}
      </h3>
      {type === 'command' && (
        <>
          {field('Name', 'name', 'suggest', 32)}
          {field('Description', 'description')}
          {choice('Text input', 'input', [
            ['none', 'No input'],
            ['required', 'Required'],
            ['optional', 'Optional'],
          ])}
          {input && (
            <>
              {field('Input name', 'inputName', 'text', 32)}
              {field('What it asks for', 'inputDescription', 'Type your answer')}
              <small>
                Use <code>{'{' + variable + '}'}</code> in your messages.
              </small>
              {extras.map((o, i) => (
                <div className="extra-input" key={i}>
                  <div className="row spread">
                    <strong>Input {i + 2}</strong>
                    <button
                      className="icon"
                      title="Remove input"
                      onClick={() =>
                        set('extraInputs', JSON.stringify(extras.filter((_, j) => j !== i)))
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                  <label className="field">
                    Input name
                    <input
                      value={o.name}
                      maxLength={32}
                      onChange={(e) => updateExtra(i, { name: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    What it asks for
                    <input
                      value={o.description}
                      maxLength={100}
                      onChange={(e) => updateExtra(i, { description: e.target.value })}
                    />
                  </label>
                  <label className="row toggle">
                    <input
                      type="checkbox"
                      checked={o.required}
                      onChange={(e) => updateExtra(i, { required: e.target.checked })}
                    />
                    Required
                  </label>
                </div>
              ))}
              {extras.length < 9 && (
                <button
                  className="btn"
                  style={{ marginTop: 16 }}
                  onClick={() =>
                    set(
                      'extraInputs',
                      JSON.stringify([
                        ...extras,
                        {
                          name: 'input' + (extras.length + 2),
                          description: 'Type your answer',
                          required: false,
                        },
                      ]),
                    )
                  }
                >
                  + Add input
                </button>
              )}
            </>
          )}
        </>
      )}
      {type.endsWith('Menu') && (
        <>
          {field('Menu name', 'name', '', 32)}
          <p>
            Members use Apps on a {type === 'messageMenu' ? 'message' : 'profile'}. Insert {'{target}'}{' '}
            for the selected {type === 'messageMenu' ? 'message link' : 'member'}.
          </p>
        </>
      )}
      {event && block.id === start.id && (
        <p>
          This feature starts automatically when a member{' '}
          {type === 'join' ? 'joins' : type === 'boost' ? 'starts boosting' : 'leaves'} your server.
        </p>
      )}
      {type === 'role' && (
        <>
          <label className="field">
            Role ID
            <input
              value={d.role || ''}
              list="roles"
              inputMode="numeric"
              onChange={(e) => set('role', e.target.value)}
              placeholder="Choose a role or enter its ID"
            />
          </label>
          <datalist id="roles">
            {bot.roles?.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </datalist>
          <small>
            {bot.roles?.find((r) => r.id === d.role)?.name ||
              'Add the role ID to GLITCH_ROLE_IDS in .env and restart. Glitch needs Manage Roles and a higher role.'}
          </small>
          {field('Audit log reason', 'reason', 'Optional', 256)}
        </>
      )}
      {type === 'send' && (
        <>
          <label className="field">
            Channel
            <input
              list="channels"
              value={d.channel}
              placeholder="suggestions"
              onChange={(e) => set('channel', e.target.value.replace(/^#/, ''))}
            />
          </label>
          <datalist id="channels">
            {!event && <option value="current" />}
            {bot.channels.map((c) => (
              <option key={c.id} value={c.id}>
                #{c.name}
              </option>
            ))}
          </datalist>
          <small>
            {bot.channels.find((c) => c.id === d.channel)?.name ||
              'Enter a channel name, ID' + (event ? '.' : ' or “current”.')}{' '}
            Check who can read it.
          </small>
        </>
      )}
      {type === 'reply' &&
        choice('Visible to', 'private', [
          ['true', 'Only the person who ran it'],
          ['false', 'Everyone in the channel'],
        ])}
      {['reply', 'send', 'dm'].includes(type) && (
        <>
          <label className="field" htmlFor="composer">
            Message
          </label>
          <div className="composer">
            <div className="row">
              {[Bold, Italic, Underline, Strikethrough].map((Format, i) => (
                <button
                  key={i}
                  className="icon"
                  title={['Bold', 'Italic', 'Underline', 'Strikethrough'][i]}
                  onClick={() => insert(['**', '*', '__', '~~'][i], true)}
                >
                  <Format />
                </button>
              ))}
            </div>
            <textarea
              id="composer"
              rows={6}
              maxLength={2000}
              ref={area}
              placeholder="Write a message…"
              value={d.message}
              onChange={(e) => set('message', e.target.value)}
            />
            <small>{d.message.length} / 2,000</small>
          </div>
          <h4 className="row">
            <Braces /> Insert variable
          </h4>
          <div className="row wrap">
            {variables.map((v) => (
              <button key={v} className="token" onClick={() => insert('{' + v + '}')}>
                {'{' + v + '}'}
              </button>
            ))}
          </div>
          {!input && start.type === 'command' && (
            <p>Enable a text input on your slash command to use the member’s answer.</p>
          )}
        </>
      )}
      {type === 'react' && (
        <>
          {field('Emoji', 'emoji')}
          <div className="row wrap">
            {['👍', '👎', '✅', '❌', '🔥', '💜', '🎉'].map((v) => (
              <button className="icon" key={v} onClick={() => set('emoji', v)}>
                {v}
              </button>
            ))}
          </div>
          <p>Reacts to the last channel message sent on this path.</p>
        </>
      )}
      {type === 'condition' && (
        <>
          {choice('Check', 'field', [
            ['user', 'Member mention'],
            ['server', 'Server name'],
            ...(!event ? [['channel', 'Channel name']] : []),
            ...(input ? [['text', 'Command input']] : []),
          ])}
          {choice('Comparison', 'operator', [
            ['equals', 'Equals'],
            ['contains', 'Contains'],
            ['empty', 'Is empty'],
          ])}
          {d.operator !== 'empty' && field('Value', 'value', 'What to compare against')}
          <p>Matches ignore capitalization. Connect both Yes and No on the canvas.</p>
        </>
      )}
      {!triggers.includes(type) && (
        <button className="btn danger" onClick={remove}>
          <Trash2 />
          Remove block
        </button>
      )}
    </>
  )
}
