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
export const games = ['Circuit', 'Chess', 'Targets', 'Pool', 'XO']
export type Player = {
  id: string
  name: string
  look: Look
  x: number
  y: number
  heading?: number
  game: string
}
export type Match = { seats: string[]; moves: string[] }
export type Snapshot = {
  count?: number
  me: Player
  players: Player[]
  wallet: Wallet
  match?: Match
  token?: string
  access?: string
  voice?: string
}

export const capacity = 300
export const edge = 220
export const venues = [
  { x: -145, z: -54, label: 'Turbo Ridge', color: 0xf55338 },
  { x: 0, z: -158, label: 'Crown Keep', color: 0xec9d31 },
  { x: 145, z: -54, label: 'Pulse Range', color: 0x3089ef },
  { x: 106, z: 133, label: 'Eight Ball', color: 0x10ab88 },
  { x: -106, z: 133, label: 'Neon XO', color: 0xe54f99 },
]
