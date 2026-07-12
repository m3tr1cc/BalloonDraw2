import * as THREE from 'three'
import type { BalloonMaterial, Point2D } from './types'
import { MATERIAL_PRESETS } from './utils'

function mulberry32(seed: number): () => number {
  let value = seed >>> 0
  return () => {
    value += 0x6d2b79f5
    let result = value
    result = Math.imul(result ^ (result >>> 15), result | 1)
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61)
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296
  }
}

function createNormalTexture(seed: number): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to create foil normal texture')

  context.fillStyle = 'rgb(128,128,255)'
  context.fillRect(0, 0, size, size)
  const random = mulberry32(seed)

  for (let crease = 0; crease < 16; crease += 1) {
    const x = random() * size
    const y = random() * size
    const length = 12 + random() * 44
    const angle = random() * Math.PI * 2
    const gradient = context.createLinearGradient(
      x - Math.sin(angle) * 3,
      y + Math.cos(angle) * 3,
      x + Math.sin(angle) * 3,
      y - Math.cos(angle) * 3,
    )
    gradient.addColorStop(0, 'rgba(98,154,255,0)')
    gradient.addColorStop(0.45, 'rgba(88,166,255,.85)')
    gradient.addColorStop(0.55, 'rgba(176,91,255,.72)')
    gradient.addColorStop(1, 'rgba(128,128,255,0)')
    context.strokeStyle = gradient
    context.lineWidth = 4 + random() * 4
    context.beginPath()
    context.moveTo(x, y)
    context.quadraticCurveTo(
      x + Math.cos(angle) * length * 0.45 + (random() - 0.5) * 9,
      y + Math.sin(angle) * length * 0.45 + (random() - 0.5) * 9,
      x + Math.cos(angle) * length,
      y + Math.sin(angle) * length,
    )
    context.stroke()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.NoColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(1.6, 1.6)
  texture.needsUpdate = true
  return texture
}

function createRainbowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to create rainbow texture')
  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height)
  gradient.addColorStop(0, '#28d9ff')
  gradient.addColorStop(0.18, '#5968ff')
  gradient.addColorStop(0.36, '#f04cff')
  gradient.addColorStop(0.54, '#ff3d7f')
  gradient.addColorStop(0.72, '#ffd84a')
  gradient.addColorStop(0.88, '#62f5c2')
  gradient.addColorStop(1, '#42baff')
  context.fillStyle = gradient
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.globalCompositeOperation = 'screen'
  const shine = context.createLinearGradient(0, 0, 0, canvas.height)
  shine.addColorStop(0, 'rgba(255,255,255,.8)')
  shine.addColorStop(0.35, 'rgba(255,255,255,0)')
  shine.addColorStop(0.72, 'rgba(255,255,255,.22)')
  shine.addColorStop(1, 'rgba(0,0,0,.35)')
  context.fillStyle = shine
  context.fillRect(0, 0, canvas.width, canvas.height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.MirroredRepeatWrapping
  texture.wrapT = THREE.MirroredRepeatWrapping
  return texture
}

export function createFoilMaterial(kind: BalloonMaterial, seed: number): THREE.MeshPhysicalMaterial {
  const preset = MATERIAL_PRESETS[kind]
  const material = new THREE.MeshPhysicalMaterial({
    color: preset.color,
    metalness: preset.metalness,
    roughness: preset.roughness,
    clearcoat: preset.clearcoat,
    clearcoatRoughness: 0.08,
    iridescence: preset.iridescence,
    iridescenceIOR: 1.72,
    iridescenceThicknessRange: [120, 880],
    envMapIntensity: kind === 'rainbow' ? 2.2 : 1.7,
    normalMap: createNormalTexture(seed),
    normalScale: new THREE.Vector2(0.32, 0.32),
  })
  if (kind === 'rainbow') material.map = createRainbowTexture()
  return material
}

function createSeamMaterial(kind: BalloonMaterial): THREE.MeshPhysicalMaterial {
  const color = kind === 'gold' ? 0x7a4b08 : kind === 'silver' ? 0x77879a : 0x43315f
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.96,
    roughness: 0.3,
    clearcoat: 0.5,
    envMapIntensity: 1.25,
  })
}

function flattenGeometry(geometry: THREE.BufferGeometry, amount: number): void {
  const positions = geometry.getAttribute('position')
  for (let index = 0; index < positions.count; index += 1) {
    positions.setZ(index, positions.getZ(index) * amount)
  }
  positions.needsUpdate = true
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
}

export interface StrokeVisual {
  group: THREE.Group
  width: number
  height: number
  center: Point2D
}

export function createStrokeVisual(
  points: Point2D[],
  radius: number,
  kind: BalloonMaterial,
  seed: number,
): StrokeVisual {
  const minX = Math.min(...points.map((point) => point.x))
  const maxX = Math.max(...points.map((point) => point.x))
  const minY = Math.min(...points.map((point) => point.y))
  const maxY = Math.max(...points.map((point) => point.y))
  const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }
  const localPoints = points.map((point) => new THREE.Vector3(point.x - center.x, point.y - center.y, 0))
  if (localPoints.length === 1) localPoints.push(localPoints[0].clone().add(new THREE.Vector3(0.001, 0, 0)))
  const curve = new THREE.CatmullRomCurve3(localPoints, false, 'centripetal', 0.25)
  const segments = Math.max(20, Math.min(260, localPoints.length * 5))
  const group = new THREE.Group()
  const seamMaterial = createSeamMaterial(kind)
  const foilMaterial = createFoilMaterial(kind, seed)

  const seamGeometry = new THREE.TubeGeometry(curve, segments, radius * 1.08, 12, false)
  flattenGeometry(seamGeometry, 0.22)
  const seam = new THREE.Mesh(seamGeometry, seamMaterial)
  seam.position.z = -radius * 0.13
  seam.castShadow = true
  seam.receiveShadow = true
  group.add(seam)

  const geometry = new THREE.TubeGeometry(curve, segments, radius, 18, false)
  flattenGeometry(geometry, 0.52)
  const balloon = new THREE.Mesh(geometry, foilMaterial)
  balloon.castShadow = true
  balloon.receiveShadow = true
  group.add(balloon)

  const capGeometry = new THREE.SphereGeometry(radius, 22, 12)
  for (const end of [localPoints[0], localPoints[localPoints.length - 1]]) {
    const capSeam = new THREE.Mesh(capGeometry.clone(), seamMaterial)
    capSeam.position.copy(end)
    capSeam.position.z = -radius * 0.12
    capSeam.scale.set(1.08, 1.08, 0.22)
    capSeam.castShadow = true
    group.add(capSeam)

    const cap = new THREE.Mesh(capGeometry.clone(), foilMaterial)
    cap.position.copy(end)
    cap.scale.z = 0.52
    cap.castShadow = true
    group.add(cap)
  }
  capGeometry.dispose()
  group.scale.setScalar(0.001)

  return {
    group,
    width: maxX - minX + radius * 2.2,
    height: maxY - minY + radius * 2.2,
    center,
  }
}

export interface LetterVisual {
  group: THREE.Group
  width: number
  height: number
}

function createLetterMask(character: string, outline: boolean): { texture: THREE.CanvasTexture; aspect: number } {
  const measureCanvas = document.createElement('canvas')
  const measureContext = measureCanvas.getContext('2d')
  if (!measureContext) throw new Error('Unable to measure balloon lettering')
  measureContext.font = '900 190px Arial Black, Arial, sans-serif'
  const measuredWidth = Math.max(76, measureContext.measureText(character).width)
  const width = Math.ceil(measuredWidth + 54)
  const height = 256
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to create balloon lettering')
  context.font = '900 190px Arial Black, Arial, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  context.lineCap = 'round'
  if (outline) {
    context.strokeStyle = '#fff'
    context.lineWidth = 16
    context.strokeText(character, width / 2, height / 2 + 9)
  } else {
    context.fillStyle = '#fff'
    context.fillText(character, width / 2, height / 2 + 9)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.NoColorSpace
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  return { texture, aspect: width / height }
}

function createLetterBump(mask: THREE.CanvasTexture): THREE.CanvasTexture {
  const source = mask.image as HTMLCanvasElement
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to create balloon inflation map')
  context.filter = 'blur(10px)'
  context.drawImage(source, 0, 0)
  context.filter = 'blur(4px)'
  context.globalAlpha = 0.78
  context.drawImage(source, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.NoColorSpace
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  return texture
}

export function createLetterVisual(
  character: string,
  size: number,
  kind: BalloonMaterial,
  seed: number,
): LetterVisual {
  const mask = createLetterMask(character, false)
  const outline = createLetterMask(character, true)
  const bump = createLetterBump(mask.texture)
  const width = size * mask.aspect
  const height = size
  const group = new THREE.Group()
  const seamGeometry = new THREE.PlaneGeometry(width * 1.06, height * 1.06, 20, 20)
  const seamMaterial = createSeamMaterial(kind)
  seamMaterial.alphaMap = outline.texture
  seamMaterial.alphaTest = 0.05
  seamMaterial.transparent = true
  seamMaterial.side = THREE.DoubleSide
  const seam = new THREE.Mesh(seamGeometry, seamMaterial)
  seam.position.z = -size * 0.055
  seam.castShadow = true
  group.add(seam)

  const geometry = new THREE.PlaneGeometry(width, height, 36, 36)
  const material = createFoilMaterial(kind, seed)
  material.alphaMap = mask.texture
  material.displacementMap = bump
  material.displacementScale = size * 0.24
  material.bumpMap = bump
  material.bumpScale = size * 0.045
  material.alphaTest = 0.05
  material.transparent = true
  material.side = THREE.DoubleSide
  const balloon = new THREE.Mesh(geometry, material)
  balloon.castShadow = true
  balloon.receiveShadow = true
  group.add(balloon)
  group.scale.setScalar(0.001)
  return { group, width: width * 1.12, height: height * 1.08 }
}

export function disposeVisual(group: THREE.Group): void {
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    object.geometry.dispose()
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) {
      if (material instanceof THREE.MeshPhysicalMaterial) {
        const textures = new Set([
          material.map,
          material.normalMap,
          material.alphaMap,
          material.bumpMap,
          material.displacementMap,
        ])
        for (const texture of textures) texture?.dispose()
      }
      material.dispose()
    }
  })
}
