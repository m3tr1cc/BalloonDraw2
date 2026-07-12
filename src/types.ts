import type * as THREE from 'three'
import type { Body } from 'matter-js'

export type BalloonMaterial = 'gold' | 'silver' | 'rainbow'

export interface Point2D {
  x: number
  y: number
}

export interface StrokeSample extends Point2D {
  time: number
  pressure: number
}

export interface MaterialPreset {
  color: number
  metalness: number
  roughness: number
  clearcoat: number
  iridescence: number
}

export interface BalloonBinding {
  id: number
  group: THREE.Group
  body: Body
  kind: 'stroke' | 'idle'
  bornAt: number
  phase: number
  anchor?: Point2D
  removing: boolean
}

export interface SceneController {
  setMaterial: (material: BalloonMaterial) => void
  clear: () => void
  capture: () => Promise<boolean>
}
