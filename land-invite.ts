import { ButtonStyle, ComponentType, MessageFlags, type ButtonInteraction } from 'discord.js'
export const playId = 'glitch:land:play'
export const velvetId = 'glitch:velvet:play'
type Destination = 'land' | 'velvet'
// Discord loads the same app URL for every launch. Keep only a destination, never a player credential.
const destinations = new Map<string, { game: Destination; expires: number }>()
export function destinationFor(id: unknown) {
  if (typeof id !== 'string') return
  const found = destinations.get(id)
  if (found && found.expires > Date.now()) return found.game
  destinations.delete(id)
}
export function invite(icon?: string, velvet = false) {
  return {
    allowedMentions: { parse: [] },
    embeds: [
      {
        color: velvet ? 0x932f49 : 0x5854da,
        author: { name: 'Game Invitation' },
        title: velvet ? 'Velvet Signal' : 'Glitch Land',
        description: velvet
          ? 'Create a private bluffing table for up to four players or challenge the house in Seals and Echo.'
          : 'Join the plaza, race a CPU on four circuits or play a round of 8-ball.',
        ...(icon ? { thumbnail: { url: icon } } : {}),
      },
    ],
    components: [
      {
        type: ComponentType.ActionRow as const,
        components: [
          {
            type: ComponentType.Button as const,
            style: ButtonStyle.Primary as const,
            custom_id: velvet ? velvetId : playId,
            label: 'Play',
          },
        ],
      },
    ],
  }
}
export async function launch(i: ButtonInteraction) {
  const velvet = i.customId === velvetId
  if (process.env.DISCORD_ACTIVITY_ENABLED !== 'false') {
    try {
      const result = await i.launchActivity({ withResponse: true })
      const id = result?.interaction?.activityInstanceId ?? result?.resource?.activityInstance?.id
      if (id) {
        destinations.delete(id)
        if (destinations.size >= 512) destinations.delete(destinations.keys().next().value!)
        destinations.set(id, { game: velvet ? 'velvet' : 'land', expires: Date.now() + 12 * 3600000 })
      }
      return result
    } catch (error) {
      const { status, code } = (error ?? {}) as { status?: number; code?: number }
      if (i.replied || i.deferred || code === 40060 || (status !== 400 && status !== 403)) throw error
    }
  }
  return i.reply({
    flags: MessageFlags.Ephemeral,
    content:
      (velvet ? 'Open Velvet Signal · ' : 'Open Glitch Land · ') +
      (process.env.PUBLIC_ORIGIN || 'https://glitch.merodev1310.workers.dev').replace(/\/$/, '') +
      (velvet ? '/?velvet' : '/?land'),
    allowedMentions: { parse: [] },
  })
}
