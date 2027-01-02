import { ButtonStyle, ComponentType, MessageFlags, type ButtonInteraction } from 'discord.js'
export const playId = 'glitch:land:play'
export function invite(icon?: string) {
  return {
    allowedMentions: { parse: [] },
    embeds: [
      {
        color: 0x5854da,
        author: { name: 'Game Invitation' },
        title: 'Glitch Land',
        description:
          'Open Games → Velvet Signal for a private bluffing table, or join the plaza for racing and 8-ball.',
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
            custom_id: playId,
            label: 'Play',
          },
        ],
      },
    ],
  }
}
export async function launch(i: ButtonInteraction) {
  if (process.env.DISCORD_ACTIVITY_ENABLED !== 'false') {
    try {
      return await i.launchActivity()
    } catch (error) {
      const { status, code } = (error ?? {}) as { status?: number; code?: number }
      if (i.replied || i.deferred || code === 40060 || (status !== 400 && status !== 403)) throw error
    }
  }
  return i.reply({
    flags: MessageFlags.Ephemeral,
    content:
      'Open Glitch Land · ' +
      (process.env.PUBLIC_ORIGIN || 'https://glitch.merodev1310.workers.dev').replace(/\/$/, '') +
      '/?land',
    allowedMentions: { parse: [] },
  })
}
