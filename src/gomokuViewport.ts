export type GomokuOrigin = { x: number; y: number }

export function panGomokuView(
  origin: GomokuOrigin,
  deltaX: number,
  deltaY: number,
  cellWidth: number,
  cellHeight: number,
) {
  const dragged = Math.hypot(deltaX, deltaY) > 5
  if (!dragged || cellWidth <= 0 || cellHeight <= 0) return { origin, dragged: false }

  return {
    origin: {
      x: Math.max(
        Number.MIN_SAFE_INTEGER,
        Math.min(Number.MAX_SAFE_INTEGER - 14, origin.x - Math.round(deltaX / cellWidth)),
      ),
      y: Math.max(
        Number.MIN_SAFE_INTEGER,
        Math.min(Number.MAX_SAFE_INTEGER - 14, origin.y - Math.round(deltaY / cellHeight)),
      ),
    },
    dragged,
  }
}