import { describe, expect, it } from 'vitest'
import { captureFilename, createTapStroke, extractContour, nextMessageIndex, resampleStroke, signedDistanceField, smoothStroke } from './utils'
import type { StrokeSample } from './types'

const point = (x: number, y: number, time = x): StrokeSample => ({ x, y, time, pressure: 0.5 })

describe('stroke processing', () => {
  it('resamples long segments and preserves endpoints', () => {
    const result = resampleStroke([point(0, 0), point(100, 0)], 20)
    expect(result.length).toBeGreaterThanOrEqual(5)
    expect(result[0].x).toBe(0)
    expect(result[result.length - 1].x).toBe(100)
  })

  it('smooths a jagged middle sample', () => {
    const result = smoothStroke([point(0, 0), point(10, 30), point(20, 0)], 1)
    expect(result[1].y).toBeLessThan(30)
  })

  it('expands a tap into a closed draw-able loop', () => {
    const result = createTapStroke(point(10, 10))
    expect(result).toHaveLength(12)
    expect(Math.hypot(result[0].x - 10, result[0].y - 10)).toBeCloseTo(18)
  })
})

describe('mask helpers', () => {
  const mask = new Uint8Array([
    0, 0, 0, 0, 0,
    0, 1, 1, 1, 0,
    0, 1, 1, 1, 0,
    0, 1, 1, 1, 0,
    0, 0, 0, 0, 0,
  ])

  it('assigns positive interior and negative exterior distances', () => {
    const field = signedDistanceField(mask, 5, 5)
    expect(field[12]).toBeGreaterThan(0)
    expect(field[0]).toBeLessThan(0)
  })

  it('extracts the perimeter without the center', () => {
    const contour = extractContour(mask, 5, 5)
    expect(contour).toHaveLength(8)
    expect(contour).not.toContainEqual({ x: 2, y: 2 })
  })
})

describe('scene utilities', () => {
  it('does not immediately repeat an idle message', () => {
    expect(nextMessageIndex(4, 2, () => 0.6)).not.toBe(2)
  })

  it('creates deterministic capture names', () => {
    expect(captureFilename(new Date(2026, 6, 12, 15, 4, 5))).toBe('balloon-draw-20260712-150405.png')
  })
})
