// A zero limit always accepts the browser's next paint, even at very high refresh rates.
// Accumulate deadlines for optional limits so 60 on a 144 Hz screen doesn't round to 48.
export function framePacer() {
  let next = 0,
    limit = -1
  return (now: number, fps: number) => {
    if (fps !== limit) {
      limit = fps
      next = now
    }
    if (!fps) return true
    if (now + 0.1 < next) return false
    const step = 1000 / fps
    next = (now - next >= step ? now : next) + step
    return true
  }
}

// Observe the browser cadence before any game cap. Use sustained fast samples
// rather than one short callback to raise the resolution controller's target.
export function frameBudget() {
  let previous = 0,
    peak = 60,
    faster = 0,
    slowest = Infinity,
    good = 0,
    scale = 1
  return {
    sample(now: number) {
      const delta = now - previous
      previous = now
      const hz = 1000 / delta
      if (delta <= 0 || hz <= peak * 1.04 || !Number.isFinite(hz)) {
        faster = 0
        slowest = Infinity
        return
      }
      slowest = Math.min(slowest, hz)
      if (++faster >= 5) {
        peak = Math.max(peak, Math.round(slowest))
        faster = 0
        slowest = Infinity
      }
    },
    target(limit: number) {
      return limit ? Math.min(peak, limit) : peak
    },
    update(actual: number, limit: number) {
      const ratio = actual / this.target(limit)
      good = ratio > 0.965 ? good + 1 : 0
      if (ratio < 0.87) scale = Math.max(0.55, scale - (ratio < 0.6 ? 0.16 : 0.08))
      if (good >= 4) {
        scale = Math.min(1, scale + 0.04)
        good = 0
      }
      return scale
    },
    reset() {
      peak = 60
      faster = 0
      slowest = Infinity
      good = 0
      scale = 1
      previous = 0
    },
  }
}
