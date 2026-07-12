import * as THREE from 'three'
import Matter from 'matter-js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { createLetterVisual, createStrokeVisual, disposeVisual } from './foil'
import { IDLE_MESSAGES } from './messages'
import type { BalloonBinding, BalloonMaterial, Point2D, StrokeSample } from './types'
import { captureFilename, clamp, createTapStroke, nextMessageIndex, resampleStroke, smoothStroke } from './utils'

const WORLD_HEIGHT = 10
const MAX_USER_BALLOONS = 32

const paletteColor: Record<BalloonMaterial, number> = {
  gold: 0xffc84a,
  silver: 0xeaf2ff,
  rainbow: 0xff58de,
}

function easeOutBack(value: number): number {
  const amount = clamp(value, 0, 1)
  const overshoot = 1.70158
  return 1 + (overshoot + 1) * Math.pow(amount - 1, 3) + overshoot * Math.pow(amount - 1, 2)
}

export class BalloonScene {
  private readonly mount: HTMLDivElement
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100)
  private readonly renderer: THREE.WebGLRenderer
  private readonly engine = Matter.Engine.create({ gravity: { x: 0, y: 0, scale: 0 } })
  private readonly root = new THREE.Group()
  private readonly resizeObserver: ResizeObserver
  private readonly boundaries: Matter.Body[] = []
  private readonly bindings: BalloonBinding[] = []

  private width = 1
  private height = 1
  private worldWidth = 10
  private selectedMaterial: BalloonMaterial = 'rainbow'
  private pointerId: number | null = null
  private drawing: StrokeSample[] = []
  private preview: THREE.Line | null = null
  private animationFrame = 0
  private lastInteraction = performance.now() - 500
  private lastMessageIndex = -1
  private idleVisible = false
  private nextId = 1
  private disposed = false
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  private lastFrame = performance.now()

  constructor(mount: HTMLDivElement) {
    this.mount = mount
    this.scene.background = new THREE.Color(0x000000)
    this.scene.add(this.root)
    this.camera.position.set(0, 0, 18)

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setClearColor(0x000000, 1)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.22
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.domElement.className = 'balloon-canvas'
    this.renderer.domElement.setAttribute('aria-label', 'Draw metallic balloons')
    this.mount.appendChild(this.renderer.domElement)

    const environment = new RoomEnvironment()
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(environment, 0.03).texture
    environment.dispose()
    pmrem.dispose()

    const hemisphere = new THREE.HemisphereLight(0xdce9ff, 0x291238, 1.75)
    this.scene.add(hemisphere)
    const key = new THREE.DirectionalLight(0xffffff, 5.4)
    key.position.set(-5, 6, 10)
    key.castShadow = true
    this.scene.add(key)
    const magenta = new THREE.PointLight(0xff39dc, 24, 24)
    magenta.position.set(7, -3, 7)
    this.scene.add(magenta)
    const cyan = new THREE.PointLight(0x28dfff, 20, 22)
    cyan.position.set(-7, 2, 6)
    this.scene.add(cyan)

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown)
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove)
    this.renderer.domElement.addEventListener('pointerup', this.onPointerEnd)
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerEnd)
    this.renderer.domElement.addEventListener('contextmenu', this.preventContextMenu)
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost)
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored)
    this.resizeObserver = new ResizeObserver(this.resize)
    this.resizeObserver.observe(this.mount)
    this.resize()
    this.animate()
  }

  setMaterial(material: BalloonMaterial): void {
    this.selectedMaterial = material
    this.lastInteraction = performance.now()
    if (this.preview) {
      const previewMaterial = this.preview.material as THREE.LineBasicMaterial
      previewMaterial.color.setHex(paletteColor[material])
    }
  }

  clear(): void {
    this.lastInteraction = performance.now()
    this.pointerId = null
    this.drawing = []
    this.removePreview()
    for (const binding of this.bindings) binding.removing = true
    this.idleVisible = false
  }

  async capture(): Promise<boolean> {
    this.renderer.render(this.scene, this.camera)
    const url = this.renderer.domElement.toDataURL('image/png')
    if (!url.startsWith('data:image/png')) return false
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = captureFilename()
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    return true
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.animationFrame)
    this.resizeObserver.disconnect()
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown)
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove)
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerEnd)
    this.renderer.domElement.removeEventListener('pointercancel', this.onPointerEnd)
    this.renderer.domElement.removeEventListener('contextmenu', this.preventContextMenu)
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost)
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored)
    this.removePreview()
    for (const binding of this.bindings) disposeVisual(binding.group)
    this.bindings.length = 0
    Matter.Composite.clear(this.engine.world, false)
    this.scene.environment?.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private readonly preventContextMenu = (event: Event): void => event.preventDefault()

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault()
    cancelAnimationFrame(this.animationFrame)
  }

  private readonly onContextRestored = (): void => {
    if (!this.disposed) this.animate()
  }

  private readonly resize = (): void => {
    const previousWidth = this.width
    const previousHeight = this.height
    this.width = Math.max(1, this.mount.clientWidth)
    this.height = Math.max(1, this.mount.clientHeight)
    this.worldWidth = WORLD_HEIGHT * (this.width / this.height)
    this.camera.left = -this.worldWidth / 2
    this.camera.right = this.worldWidth / 2
    this.camera.top = WORLD_HEIGHT / 2
    this.camera.bottom = -WORLD_HEIGHT / 2
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(this.width, this.height, false)

    if (previousWidth > 1 && previousHeight > 1) {
      for (const binding of this.bindings) {
        Matter.Body.setPosition(binding.body, {
          x: (binding.body.position.x / previousWidth) * this.width,
          y: (binding.body.position.y / previousHeight) * this.height,
        })
        if (binding.anchor) {
          binding.anchor.x = (binding.anchor.x / previousWidth) * this.width
          binding.anchor.y = (binding.anchor.y / previousHeight) * this.height
        }
      }
    }
    this.createBoundaries()
  }

  private createBoundaries(): void {
    for (const boundary of this.boundaries) Matter.Composite.remove(this.engine.world, boundary)
    this.boundaries.length = 0
    const padding = 80
    this.boundaries.push(
      Matter.Bodies.rectangle(this.width / 2, -padding / 2, this.width + padding * 2, padding, { isStatic: true }),
      Matter.Bodies.rectangle(this.width / 2, this.height + padding / 2, this.width + padding * 2, padding, { isStatic: true }),
      Matter.Bodies.rectangle(-padding / 2, this.height / 2, padding, this.height + padding * 2, { isStatic: true }),
      Matter.Bodies.rectangle(this.width + padding / 2, this.height / 2, padding, this.height + padding * 2, { isStatic: true }),
    )
    Matter.Composite.add(this.engine.world, this.boundaries)
  }

  private eventSample(event: PointerEvent): StrokeSample {
    const rect = this.renderer.domElement.getBoundingClientRect()
    return {
      x: clamp(event.clientX - rect.left, 0, rect.width),
      y: clamp(event.clientY - rect.top, 0, rect.height),
      time: event.timeStamp,
      pressure: event.pressure || 0.5,
    }
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || this.pointerId !== null) return
    event.preventDefault()
    this.lastInteraction = performance.now()
    this.clearIdle()
    this.pointerId = event.pointerId
    this.drawing = [this.eventSample(event)]
    this.renderer.domElement.setPointerCapture(event.pointerId)
    this.updatePreview()
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return
    event.preventDefault()
    const coalesced = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : []
    const events = coalesced.length ? coalesced : [event]
    for (const coalesced of events) {
      const sample = this.eventSample(coalesced)
      const previous = this.drawing[this.drawing.length - 1]
      if (!previous || Math.hypot(sample.x - previous.x, sample.y - previous.y) >= 2) this.drawing.push(sample)
    }
    this.updatePreview()
  }

  private readonly onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return
    event.preventDefault()
    if (this.renderer.domElement.hasPointerCapture(event.pointerId)) {
      this.renderer.domElement.releasePointerCapture(event.pointerId)
    }
    this.pointerId = null
    if (this.drawing.length) this.finishStroke(this.drawing)
    this.drawing = []
    this.removePreview()
    this.lastInteraction = performance.now()
  }

  private screenToWorld(point: Point2D): Point2D {
    return {
      x: (point.x / this.width - 0.5) * this.worldWidth,
      y: (0.5 - point.y / this.height) * WORLD_HEIGHT,
    }
  }

  private updatePreview(): void {
    this.removePreview()
    if (!this.drawing.length) return
    const points = this.drawing.map((sample) => {
      const world = this.screenToWorld(sample)
      return new THREE.Vector3(world.x, world.y, 1.2)
    })
    if (points.length === 1) points.push(points[0].clone().add(new THREE.Vector3(0.001, 0, 0)))
    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    const material = new THREE.LineBasicMaterial({
      color: paletteColor[this.selectedMaterial],
      transparent: true,
      opacity: 0.92,
      linewidth: 2,
    })
    this.preview = new THREE.Line(geometry, material)
    this.root.add(this.preview)
  }

  private removePreview(): void {
    if (!this.preview) return
    this.root.remove(this.preview)
    this.preview.geometry.dispose()
    ;(this.preview.material as THREE.Material).dispose()
    this.preview = null
  }

  private finishStroke(raw: StrokeSample[]): void {
    let samples = raw
    const totalTravel = raw.slice(1).reduce((sum, sample, index) => {
      const previous = raw[index]
      return sum + Math.hypot(sample.x - previous.x, sample.y - previous.y)
    }, 0)
    if (totalTravel < 8) samples = createTapStroke(raw[0], clamp(Math.min(this.width, this.height) * 0.018, 11, 20))
    samples = smoothStroke(resampleStroke(samples, clamp(Math.min(this.width, this.height) * 0.014, 7, 13)), 2)

    const worldPoints = samples.map((sample) => this.screenToWorld(sample))
    const radiusPixels = clamp(Math.min(this.width, this.height) * 0.034, 20, 38)
    const radiusWorld = (radiusPixels / this.height) * WORLD_HEIGHT
    const seed = Math.floor(performance.now() * 10) + this.nextId
    const visual = createStrokeVisual(worldPoints, radiusWorld, this.selectedMaterial, seed)
    visual.group.position.set(visual.center.x, visual.center.y, 0)
    this.root.add(visual.group)

    const partSamples = samples.filter((_, index) => index % 2 === 0)
    const parts = partSamples.map((sample) => Matter.Bodies.circle(sample.x, sample.y, radiusPixels * 0.78, {
      friction: 0.04,
      frictionAir: 0.075,
      restitution: 0.12,
    }))
    const body = Matter.Body.create({
      parts,
      friction: 0.04,
      frictionAir: 0.075,
      restitution: 0.12,
    })
    const centerScreen = {
      x: (visual.center.x / this.worldWidth + 0.5) * this.width,
      y: (0.5 - visual.center.y / WORLD_HEIGHT) * this.height,
    }
    Matter.Body.setPosition(body, centerScreen)
    Matter.Body.setInertia(body, body.inertia * 4)
    Matter.Composite.add(this.engine.world, body)
    this.bindings.push({
      id: this.nextId,
      group: visual.group,
      body,
      kind: 'stroke',
      bornAt: performance.now(),
      phase: Math.random() * Math.PI * 2,
      removing: false,
    })
    this.nextId += 1

    const userBalloons = this.bindings.filter((binding) => binding.kind === 'stroke' && !binding.removing)
    if (userBalloons.length > MAX_USER_BALLOONS) userBalloons[0].removing = true
  }

  private splitMessage(phrase: string): string[] {
    if (phrase.length <= 11) return [phrase]
    const words = phrase.split(' ')
    const first: string[] = []
    const second: string[] = []
    for (const word of words) {
      const target = first.join(' ').length <= second.join(' ').length ? first : second
      target.push(word)
    }
    return [first.join(' '), second.join(' ')].filter(Boolean)
  }

  private createIdleMessage(): void {
    this.lastMessageIndex = nextMessageIndex(IDLE_MESSAGES.length, this.lastMessageIndex)
    const phrase = IDLE_MESSAGES[this.lastMessageIndex]
    const lines = this.splitMessage(phrase)
    const maxCharacters = Math.max(...lines.map((line) => line.length))
    const size = clamp((this.worldWidth * 0.74) / Math.max(5, maxCharacters * 0.72), 0.56, 1.18)
    const lineHeight = size * 1.45
    const materials: BalloonMaterial[] = ['rainbow', 'gold', 'rainbow', 'silver', 'rainbow']

    lines.forEach((line, lineIndex) => {
      const visuals = [...line].map((character, characterIndex) => {
        if (character === ' ') return { character, visual: null, width: size * 0.45 }
        const material = materials[(characterIndex + lineIndex * 2 + this.lastMessageIndex) % materials.length]
        const visual = createLetterVisual(character, size, material, this.nextId + characterIndex)
        return { character, visual, width: visual.width + size * 0.08 }
      })
      const totalWidth = visuals.reduce((sum, item) => sum + item.width, 0)
      let cursor = -totalWidth / 2
      const y = (lines.length - 1) * lineHeight * 0.5 - lineIndex * lineHeight

      for (const item of visuals) {
        const x = cursor + item.width / 2
        cursor += item.width
        if (!item.visual) continue
        const anchorWorld = { x, y }
        const anchor = {
          x: (anchorWorld.x / this.worldWidth + 0.5) * this.width,
          y: (0.5 - anchorWorld.y / WORLD_HEIGHT) * this.height,
        }
        item.visual.group.position.set(anchorWorld.x, anchorWorld.y, 0)
        this.root.add(item.visual.group)
        const pxPerWorld = this.height / WORLD_HEIGHT
        const body = Matter.Bodies.rectangle(
          anchor.x,
          anchor.y,
          Math.max(18, item.visual.width * pxPerWorld * 0.9),
          Math.max(24, item.visual.height * pxPerWorld * 0.86),
          { frictionAir: 0.2, restitution: 0.05, chamfer: { radius: Math.max(4, size * pxPerWorld * 0.12) } },
        )
        Matter.Body.setInertia(body, body.inertia * 7)
        Matter.Composite.add(this.engine.world, body)
        this.bindings.push({
          id: this.nextId,
          group: item.visual.group,
          body,
          kind: 'idle',
          bornAt: performance.now() + Math.abs(x) * 28,
          phase: Math.random() * Math.PI * 2,
          anchor,
          removing: false,
        })
        this.nextId += 1
      }
    })
    this.idleVisible = true
  }

  private clearIdle(): void {
    if (!this.idleVisible) return
    for (const binding of this.bindings) {
      if (binding.kind === 'idle') binding.removing = true
    }
    this.idleVisible = false
  }

  private removeBinding(binding: BalloonBinding): void {
    Matter.Composite.remove(this.engine.world, binding.body)
    this.root.remove(binding.group)
    disposeVisual(binding.group)
    const index = this.bindings.indexOf(binding)
    if (index >= 0) this.bindings.splice(index, 1)
  }

  private readonly animate = (): void => {
    if (this.disposed) return
    const now = performance.now()
    const delta = Math.min(16.666, Math.max(8, now - this.lastFrame))
    this.lastFrame = now

    const hasUserBalloons = this.bindings.some((binding) => binding.kind === 'stroke' && !binding.removing)
    if (!hasUserBalloons && !this.idleVisible && this.pointerId === null && now - this.lastInteraction > 1900) {
      this.createIdleMessage()
    }

    for (const binding of this.bindings.slice()) {
      const age = Math.max(0, (now - binding.bornAt) / 720)
      if (binding.removing) {
        binding.group.scale.multiplyScalar(this.reducedMotion ? 0.72 : 0.86)
        binding.group.position.y += this.reducedMotion ? 0 : 0.018
        if (binding.group.scale.x < 0.025) this.removeBinding(binding)
        continue
      }

      const scale = this.reducedMotion ? Math.min(1, age * 2) : easeOutBack(age)
      binding.group.scale.setScalar(scale)
      const body = binding.body
      const bob = Math.sin(now * 0.00072 + binding.phase)
      if (binding.anchor) {
        const dx = binding.anchor.x - body.position.x
        const dy = binding.anchor.y - body.position.y
        Matter.Body.applyForce(body, body.position, {
          x: dx * body.mass * 0.0000014 + Math.cos(now * 0.00045 + binding.phase) * body.mass * 0.000018,
          y: dy * body.mass * 0.0000014 + bob * body.mass * 0.000012,
        })
      } else if (!this.reducedMotion) {
        Matter.Body.applyForce(body, body.position, {
          x: Math.cos(now * 0.00034 + binding.phase) * body.mass * 0.000018,
          y: (-0.000012 + bob * 0.000008) * body.mass,
        })
      }
      Matter.Body.setAngularVelocity(body, body.angularVelocity * 0.94 - body.angle * 0.0025)
      if (Math.abs(body.angle) > 0.22) Matter.Body.setAngle(body, clamp(body.angle, -0.22, 0.22))
    }

    Matter.Engine.update(this.engine, delta)

    for (const binding of this.bindings) {
      if (binding.removing) continue
      const worldX = (binding.body.position.x / this.width - 0.5) * this.worldWidth
      const worldY = (0.5 - binding.body.position.y / this.height) * WORLD_HEIGHT
      binding.group.position.x = worldX
      binding.group.position.y = worldY
      binding.group.rotation.z = -binding.body.angle
      if (!this.reducedMotion) {
        binding.group.rotation.x = Math.sin(now * 0.0005 + binding.phase) * 0.055
        binding.group.rotation.y = Math.cos(now * 0.00042 + binding.phase) * 0.065
      }
    }

    this.renderer.render(this.scene, this.camera)
    this.animationFrame = requestAnimationFrame(this.animate)
  }
}
