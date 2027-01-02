import type { Preferences } from '../land/Settings'
import type { SignalView } from '../../signal'

// Short noise bursts and resonances for card slides, dice and the brass key.
let context: AudioContext | undefined
export function playMove(v: SignalView, p: Preferences) {
  if (!p.master || !p.effects || v.stage === 'lobby') return
  try {
    const ctx = (context ??= new AudioContext())
    const velocity = (p.master * p.effects) / 10000
    function strike(delay: number, hz: number, duration: number, noise = false) {
      const at = ctx.currentTime + delay
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.00001, at)
      gain.gain.linearRampToValueAtTime(velocity * (noise ? 0.53 : 0.21), at + 0.004)
      gain.gain.exponentialRampToValueAtTime(0.00001, at + duration)
      gain.connect(ctx.destination)
      if (noise) {
        const source = ctx.createBufferSource(),
          filter = ctx.createBiquadFilter()
        const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate)
        const data = b.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
        filter.type = 'bandpass'
        filter.frequency.setValueAtTime(hz, at)
        filter.frequency.exponentialRampToValueAtTime(hz * 0.42, at + duration)
        source.buffer = b
        source.connect(filter).connect(gain)
        source.start(at)
      } else {
        const o = ctx.createOscillator()
        o.frequency.value = hz
        o.connect(gain)
        o.start(at)
        o.stop(at + duration)
      }
    }
    if (v.reveal) {
      strike(0, 220, 0.24)
      strike(0, 1800, 0.09, true)
      strike(0.035, 1616, 0.62)
      strike(0.04, 2339, 0.39)
    } else if (v.mode === 'Echo') {
      for (let i = 0; i < 6; i++) {
        strike(i * 0.063, 1300 + i * 91, 0.077, true)
        strike(i * 0.063, 508 + i * 26, 0.064)
      }
    } else {
      strike(0, 4200, 0.26, true)
      strike(0.21, 176, 0.106)
    }
  } catch {
    /* Some embedded browsers require another user gesture. */
  }
}
