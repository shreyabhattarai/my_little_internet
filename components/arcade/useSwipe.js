import { useRef } from "react"

const THRESHOLD = 18

// Returns touch handlers that report "up" | "down" | "left" | "right".
export default function useSwipe(onSwipe) {
  const startRef = useRef(null)

  return {
    onTouchStart(e) {
      const t = e.touches[0]
      startRef.current = { x: t.clientX, y: t.clientY }
    },
    onTouchEnd(e) {
      if (!startRef.current) return

      const t = e.changedTouches[0]
      const dx = t.clientX - startRef.current.x
      const dy = t.clientY - startRef.current.y
      startRef.current = null

      if (Math.max(Math.abs(dx), Math.abs(dy)) <= THRESHOLD) return

      if (Math.abs(dx) > Math.abs(dy)) onSwipe(dx > 0 ? "right" : "left")
      else onSwipe(dy > 0 ? "down" : "up")
    },
  }
}
