import { useEffect, useRef } from 'react'

// A wheel gesture advances one chapter. Touchscreens use native snap and inertia.
export function useChapterScroll(disabled: boolean) {
  const stop = useRef(() => {})
  useEffect(() => {
    if (disabled || matchMedia('(pointer: coarse)').matches) return
    const chapters = Array.from(
      document.querySelectorAll<HTMLElement>('.glitch-landing main>section,.site-foot'),
    )
    let frame = 0,
      lastWheel = 0,
      direction = 0,
      distance = 0
    const cancel = () => {
      cancelAnimationFrame(frame)
      frame = 0
      direction = distance = 0
    }
    stop.current = cancel
    function glide(to: number) {
      const from = scrollY,
        start = performance.now()
      const duration = Math.min(1050, 520 + (550 * Math.abs(to - from)) / innerHeight)
      function step(now: number) {
        const p = Math.max(0, Math.min(1, (now - start) / duration))
        // Zero velocity and acceleration on arrival.
        const ease = p * p * p * (10 + p * (6 * p - 15))
        window.scrollTo({ top: from + (to - from) * ease, behavior: 'instant' })
        frame = p < 1 ? requestAnimationFrame(step) : 0
      }
      frame = requestAnimationFrame(step)
    }
    function wheel(e: WheelEvent) {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.shiftKey ||
        Math.abs(e.deltaX) >= Math.abs(e.deltaY) ||
        !(e.target instanceof Element) ||
        !e.target.closest('.glitch-landing') ||
        document.querySelector('.shade')
      )
        return
      const now = performance.now(),
        sign = Math.sign(e.deltaY)
      const continuing = now - lastWheel < 155 && sign === direction
      lastWheel = now
      if (direction !== sign) cancel()
      e.preventDefault()
      if (frame || (continuing && distance === 0)) return
      direction = sign
      distance = (continuing ? distance : 0) + Math.abs(e.deltaY) * (e.deltaMode ? 32 : 1)
      if (distance < 12) return
      distance = 0
      const limit = document.documentElement.scrollHeight - innerHeight
      const stops = chapters.flatMap((section) => {
        const box = section.getBoundingClientRect()
        const start = Math.min(limit, scrollY + box.top)
        const end = scrollY + box.bottom - innerHeight
        return end - start > 8 ? [start, end] : [start]
      })
      // Preserve access to every row in expanded FAQs and long search results.
      const next = (sign > 0 ? stops : stops.reverse()).find((y) => (y - scrollY) * sign > 3)
      if (next !== undefined)
        glide(scrollY + sign * Math.min(innerHeight * 1.08, Math.abs(next - scrollY)))
    }
    window.addEventListener('wheel', wheel, { passive: false })
    const interrupts = ['pointerdown', 'keydown', 'touchstart', 'resize', 'blur']
    interrupts.forEach((key) => window.addEventListener(key, cancel))
    return () => {
      cancel()
      window.removeEventListener('wheel', wheel)
      interrupts.forEach((key) => window.removeEventListener(key, cancel))
    }
  }, [disabled])
  return stop
}
