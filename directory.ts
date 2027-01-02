import { catalog, type Entry } from './bot/catalog.ts'
const economy = {
  land: 'Invite this channel to play Glitch Land or get a private player code.',
  velvet: 'Invite this channel to Velvet Signal or get a private player code.',
  line: 'Post a Glitch Land invitation with a Play button.',
  give: 'Give Glitch Land demo points to a member, including yourself.',
  daily: 'Claim your daily points once per UTC day.',
  work: 'Earn points for a shift, up to ten times a day.',
  credits: 'Check a balance or send points to another member.',
  points: 'View the standings or adjust a member’s balance as a manager.',
  leaderboard: 'Find the highest XP earners in your server.',
  profile: 'See level, rank, XP and points for a member.',
  shop: 'Browse, buy and equip dashboard themes.',
  link: 'See how to access your Discord rewards on the dashboard.',
}
const controls = {
  command: 'Switch a built-in command on or off.',
  module: 'Switch an entire category on or off.',
  modules: 'Review which command categories are enabled.',
  diagnose: 'Check a command’s settings and bot connection.',
}
export const reserved: Entry[] = [
  ...Object.entries(economy).map(([name, description]) => ({ name, description, category: 'Rewards' })),
  ...Object.entries(controls).map(([name, description]) => ({
    name,
    description,
    category: 'Controls',
  })),
]
export const directory = [...catalog, ...reserved]
export const categories = [...new Set(directory.map((e) => e.category))]
export const isDisabled = (name: string, disabled: string[]) =>
  disabled.includes(name) ||
  disabled.includes('module:' + directory.find((e) => e.name === name)?.category)

export const grouped = ['pug', 'space', 'dadjoke', 'cat', 'dog']
export const slashPath = (name: string) => (grouped.includes(name) ? '/more1 ' + name : '/' + name)
