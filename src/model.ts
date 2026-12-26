import {
  Slash,
  UserRoundPlus,
  UserRoundMinus,
  UserRound,
  MessageSquare,
  Send,
  Reply,
  SmilePlus,
  Mail,
  GitBranch,
  BadgePlus,
  Gem,
} from 'lucide-react'
import type { Block, Flow, Kind } from '../flow'
export type Page =
  'home' | 'library' | 'builder' | 'help' | 'features' | 'activity' | 'site' | 'commands' | 'rewards'
export type Bot = {
  connected: boolean
  server: string
  invite?: string
  error?: string
  discord?: string
  disabled?: string[]
  labels?: Record<string, string>
  ready?: boolean
  channels: { name: string; id: string }[]
  roles?: { name: string; id: string }[]
}
export type Workspace = {
  revision: number
  flows: Flow[]
  runs: { id: string; ok: boolean; at: number }[]
  bot: Bot
}
export type Update =
  { flow: Flow } | { remove: string } | { retry: true } | { toggle: string; enabled: boolean }
export const triggers: Kind[] = ['command', 'userMenu', 'messageMenu', 'join', 'leave', 'boost']
export const actions: Kind[] = ['send', 'reply', 'react', 'dm', 'condition', 'role']
export const memberEvent = (type: Kind) => ['join', 'leave', 'boost'].includes(type)
export const names: Record<Kind, string> = {
  command: 'Slash command',
  userMenu: 'User menu',
  messageMenu: 'Message menu',
  join: 'Member joins',
  leave: 'Member leaves',
  send: 'Send to a channel',
  reply: 'Reply',
  react: 'React',
  dm: 'DM the member',
  condition: 'Condition',
  role: 'Give a role',
  boost: 'Member boosts',
}
export const icons = {
  command: Slash,
  userMenu: UserRound,
  messageMenu: MessageSquare,
  join: UserRoundPlus,
  leave: UserRoundMinus,
  send: Send,
  reply: Reply,
  react: SmilePlus,
  dm: Mail,
  condition: GitBranch,
  role: BadgePlus,
  boost: Gem,
}
export const uid = () => crypto.randomUUID()
export const triggerOf = (flow: Flow) => flow.nodes.find((n) => triggers.includes(n.type))!
export function title(n: Block) {
  if (n.type === 'command') return '/' + n.data.name
  return n.data.name || names[n.type]
}
export function detail(n: Block) {
  const d = n.data
  switch (n.type) {
    case 'send':
      return '#' + d.channel + ' · ' + d.message
    case 'condition':
      return d.field + ' ' + d.operator + ' ' + d.value
    case 'command':
      return d.input !== 'none' ? '↳ ' + (d.inputName || 'text') + ' · ' + d.input : d.description
    case 'role':
      return d.role || 'Choose a role'
    case 'boost':
    case 'join':
    case 'leave':
      return 'Server event'
    case 'userMenu':
    case 'messageMenu':
      return names[n.type]
    default:
      return d.emoji || d.message || 'Write a message'
  }
}
export function newAction(type: Kind, event: boolean): Block {
  const defaults: Partial<Record<Kind, Block['data']>> = {
    role: { role: '', reason: '' },
    send: { channel: event ? 'welcome' : 'current', message: '' },
    dm: { message: '' },
    reply: { private: 'true', message: '' },
    react: { emoji: '👍' },
    condition: { field: 'user', operator: 'contains', value: '' },
  }
  return { id: uid(), type, x: 0, y: 0, data: defaults[type] || {} }
}
export async function workspace(change?: Update & { revision: number }): Promise<Workspace> {
  const response = await fetch(
    '/api/workspace',
    change
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) }
      : {},
  )
  const value = await response.json()
  if (!response.ok) throw new Error(value)
  return value
}
