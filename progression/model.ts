/** Shared by the web shop, command handlers and reward calculations. */
export const rules = {
  xpPerLevel: 100,
  xpPerMessage: 10,
  cooldownSeconds: 60,
  levelBonus: 25,
  milestoneBonus: 100,
  milestoneEvery: 5,
  daily: 20,
  work: 5,
  workLimit: 10,
} as const

export type Theme = {
  id: string
  name: string
  price: number
  /** Background, primary accent and secondary accent. */
  colors: [string, string, string]
}

export const themes: Theme[] = [
  { id: 'default', name: 'Glitch', price: 0, colors: ['#eeefec', '#10110f', '#555752'] },
  { id: 'mint', name: 'Mint terminal', price: 40, colors: ['#071310', '#80f4bd', '#d1ffaf'] },
  { id: 'sunset', name: 'Afterglow', price: 100, colors: ['#1b0e14', '#ffb38b', '#ffacdb'] },
  { id: 'ocean', name: 'Deep tide', price: 175, colors: ['#050f1c', '#8ecbff', '#87f6f1'] },
  { id: 'nebula', name: 'Nebula', price: 300, colors: ['#130c25', '#caabff', '#ff8edb'] },
]

export type Entry = {
  id: string
  name: string
  xp: number
  level: number
  /** Ranks start at 1. Unregistered profiles have rank 0. */
  rank: number
}

export type Profile = Entry & {
  look?: import('../land-model.ts').Look
  items?: Record<string, boolean>
  bonus?: number
  points: number
  theme: string
  owned: string[]
  claimedToday: boolean
  workToday: number
}

export type Reward = Profile & { earned: number; xpEarned: number }
