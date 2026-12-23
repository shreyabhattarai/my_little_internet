export function readVar(el, name, fallback) {
  if (!el) return fallback
  const val = getComputedStyle(el).getPropertyValue(name).trim()
  return val || fallback
}

const MAX_DPR = 2

// Backs the canvas with device pixels while drawing in logical units.
export function prepareCanvas(canvas, width, height) {
  const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1)
  const pxW = Math.round(width * dpr)
  const pxH = Math.round(height * dpr)

  if (canvas.width !== pxW || canvas.height !== pxH) {
    canvas.width = pxW
    canvas.height = pxH
  }

  const ctx = canvas.getContext("2d")
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}
