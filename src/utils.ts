import type { BalloonMaterial, MaterialPreset, Point2D, StrokeSample } from './types'

export const MATERIAL_PRESETS: Record<BalloonMaterial, MaterialPreset> = {
  gold: {
    color: 0xffbd2e,
    metalness: 1,
    roughness: 0.16,
    clearcoat: 0.82,
    iridescence: 0.08,
  },
  silver: {
    color: 0xdce6f2,
    metalness: 1,
    roughness: 0.12,
    clearcoat: 0.92,
    iridescence: 0.15,
  },
  rainbow: {
    color: 0xf0f6ff,
    metalness: 0.94,
    roughness: 0.13,
    clearcoat: 1,
    iridescence: 1,
  },
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function distance(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function resampleStroke(points: StrokeSample[], spacing = 12): StrokeSample[] {
  if (points.length < 2) return points.slice()

  const result: StrokeSample[] = [points[0]]
  let previous = points[0]
  let carry = 0

  for (let index = 1; index < points.length; index += 1) {
    const current = points[index]
    const segment = distance(previous, current)
    if (segment === 0) continue

    let walked = spacing - carry
    while (walked <= segment) {
      const ratio = walked / segment
      result.push({
        x: previous.x + (current.x - previous.x) * ratio,
        y: previous.y + (current.y - previous.y) * ratio,
        time: previous.time + (current.time - previous.time) * ratio,
        pressure: previous.pressure + (current.pressure - previous.pressure) * ratio,
      })
      walked += spacing
    }
    carry = Math.max(0, segment - (walked - spacing))
    previous = current
  }

  const last = points[points.length - 1]
  if (distance(result[result.length - 1], last) > spacing * 0.35) result.push(last)
  return result
}

export function smoothStroke(points: StrokeSample[], passes = 2): StrokeSample[] {
  let smoothed = points.slice()
  for (let pass = 0; pass < passes; pass += 1) {
    if (smoothed.length < 3) break
    const next = [smoothed[0]]
    for (let index = 1; index < smoothed.length - 1; index += 1) {
      const previous = smoothed[index - 1]
      const current = smoothed[index]
      const following = smoothed[index + 1]
      next.push({
        x: previous.x * 0.2 + current.x * 0.6 + following.x * 0.2,
        y: previous.y * 0.2 + current.y * 0.6 + following.y * 0.2,
        time: current.time,
        pressure: previous.pressure * 0.2 + current.pressure * 0.6 + following.pressure * 0.2,
      })
    }
    next.push(smoothed[smoothed.length - 1])
    smoothed = next
  }
  return smoothed
}

export function createTapStroke(point: StrokeSample, radius = 18): StrokeSample[] {
  return Array.from({ length: 12 }, (_, index) => {
    const angle = (index / 11) * Math.PI * 2
    return {
      ...point,
      x: point.x + Math.cos(angle) * radius,
      y: point.y + Math.sin(angle) * radius,
      time: point.time + index,
    }
  })
}

export function signedDistanceField(mask: Uint8Array, width: number, height: number): Float32Array {
  const result = new Float32Array(mask.length)
  const boundary: Point2D[] = []

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x
      const value = mask[index] > 0
      const neighbors = [
        x > 0 ? mask[index - 1] > 0 : false,
        x < width - 1 ? mask[index + 1] > 0 : false,
        y > 0 ? mask[index - width] > 0 : false,
        y < height - 1 ? mask[index + width] > 0 : false,
      ]
      if (neighbors.some((neighbor) => neighbor !== value)) boundary.push({ x, y })
    }
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x
      let nearest = Number.POSITIVE_INFINITY
      for (const edge of boundary) nearest = Math.min(nearest, Math.hypot(edge.x - x, edge.y - y))
      result[index] = (mask[index] > 0 ? 1 : -1) * (Number.isFinite(nearest) ? nearest : 0)
    }
  }
  return result
}

export function extractContour(mask: Uint8Array, width: number, height: number): Point2D[] {
  const contour: Point2D[] = []
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x
      if (!mask[index]) continue
      if (!mask[index - 1] || !mask[index + 1] || !mask[index - width] || !mask[index + width]) {
        contour.push({ x, y })
      }
    }
  }
  return contour
}

export function nextMessageIndex(length: number, previous: number, random = Math.random): number {
  if (length <= 1) return 0
  let next = Math.floor(random() * length)
  if (next === previous) next = (next + 1) % length
  return next
}

export function captureFilename(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `balloon-draw-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.png`
}
