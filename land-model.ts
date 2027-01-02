import type { SignalReply } from './signal.ts'
export const wardrobe = {
  Skin: ['Honey', 'Cocoa', 'Porcelain', 'Bronze', 'Umber', 'Rose'],
  Face: ['Smile', 'Wink', 'Fierce', 'Blush'],
  Hair: ['Midnight', 'Copper', 'Ice', 'Bubblegum', 'Buzz'],
  Shirt: ['Cloud', 'Lagoon', 'Cherry', 'Grape', 'Sunset'],
  Pants: ['Ink', 'Denim', 'Moss', 'Plum'],
  Shoes: ['Snow', 'Jet', 'Lime', 'Scarlet'],
  Glasses: ['None', 'Shades', 'Rounds', 'Visor'],
  Mask: ['None', 'Stealth', 'Mint', 'Cyber'],
  Watch: ['None', 'Steel', 'Gold', 'Pulse'],
}
export type Slot = keyof typeof wardrobe
export const slots = Object.keys(wardrobe) as Slot[]
export type Look = Partial<Record<Slot, number>>
export type Wallet = { look: Look; items: string[]; points: number; bonus: number }
export const empty: Wallet = { look: {}, items: [], points: 0, bonus: 0 }
export function item(s: string) {
  const [slot, index] = s.split('-') as [Slot, string]
  if (
    !slots.includes(slot) ||
    !/^\d$/.test(index) ||
    s !== slot + '-' + index ||
    !wardrobe[slot][+index]
  )
    throw Error('Unknown cosmetic')
  const price =
    slot === 'Skin' || index === '0'
      ? 0
      : (
          { Face: 3, Hair: 6, Shirt: 5, Pants: 4, Shoes: 4, Glasses: 8, Mask: 8, Watch: 10 } as Record<
            string,
            number
          >
        )[slot] * Number(index)
  return { slot, index: Number(index), price }
}
export const games = ['Race Island', 'Eight Ball', 'Velvet Signal']
export const shops: Record<string, Slot[]> = {
  'Thread Club': ['Shirt', 'Pants', 'Shoes'],
  'Blade & Comb': ['Hair', 'Face', 'Skin'],
  'Optic Lab': ['Watch', 'Mask', 'Glasses'],
}
export const shopSlots = (name: string) => (Object.hasOwn(shops, name) ? shops[name] : undefined)
export type Player = {
  id: string
  name: string
  look: Look
  x: number
  y: number
  heading?: number
  game: string
}
export type Snapshot = {
  signal?: SignalReply
  count?: number
  me: Player
  players: Player[]
  wallet: Wallet
  token?: string
  access?: string
  voice?: string
}

export const capacity = 300
export const edge = 220
export const venues = [
  { x: -145, z: -54, label: 'Race Island', detail: 'CPU racing', color: 0xf55338 },
  { x: 0, z: -158, label: 'Thread Club', detail: 'Clothing', color: 0xec9d31 },
  { x: 145, z: -54, label: 'Blade & Comb', detail: 'Barber', color: 0x3089ef },
  { x: 106, z: 133, label: 'Eight Ball', detail: 'Pool hall', color: 0x10ab88 },
  { x: -106, z: 133, label: 'Optic Lab', detail: 'Accessories', color: 0xe54f99 },
]
