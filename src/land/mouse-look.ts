// Hover works even in embedded clients that disallow pointer lock.
export function attachLook(
  canvas: HTMLCanvasElement,
  paused: () => boolean,
  turn: (dx: number, dy: number) => void,
) {
  const listeners = new AbortController()
  const { signal } = listeners
  let locked = false
  let free = false
  let previous: PointerEvent | null = null
  const setFree = (value: boolean) => {
    previous = null
    free = value
    canvas.classList.toggle('gl-free', value)
  }
  const release = () => {
    setFree(true)
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }
  document.addEventListener(
    'pointerlockchange',
    () => {
      const active = document.pointerLockElement === canvas
      if (locked && !active) setFree(true)
      locked = active
      previous = null
      if (active && (paused() || free)) release()
    },
    { signal },
  )
  document.addEventListener(
    'mousemove',
    (e) => {
      if (locked && !free && !paused()) turn(e.movementX, e.movementY)
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (paused() || e.button !== 0 || locked) return
      if (e.pointerType === 'mouse') {
        setFree(false)
        try {
          canvas.requestPointerLock?.()?.catch(() => {})
        } catch {
          // Some clients throw synchronously when the iframe lacks permission.
        }
      } else {
        canvas.setPointerCapture(e.pointerId)
      }
      previous = e
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (locked || paused()) return
      if (e.pointerType === 'mouse' ? free : !canvas.hasPointerCapture(e.pointerId)) return
      // Reset the baseline when crossing the HUD, changing devices, or regaining focus.
      if (previous?.pointerId === e.pointerId) {
        turn(e.clientX - previous.clientX, e.clientY - previous.clientY)
      }
      previous = e
    },
    { signal },
  )
  const forget = () => {
    previous = null
  }
  canvas.addEventListener('pointerleave', forget, { signal })
  canvas.addEventListener('lostpointercapture', forget, { signal })
  window.addEventListener('blur', release, { signal })
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && !paused()) release()
    },
    { signal },
  )
  return () => {
    listeners.abort()
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    setFree(false)
  }
}
