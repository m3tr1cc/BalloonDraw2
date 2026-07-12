import { Camera, Check, DownloadSimple, ArrowClockwise } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { BalloonScene } from './BalloonScene'
import type { BalloonMaterial } from './types'

const materials: Array<{ id: BalloonMaterial; label: string }> = [
  { id: 'gold', label: 'Gold balloons' },
  { id: 'silver', label: 'Silver balloons' },
  { id: 'rainbow', label: 'Rainbow balloons' },
]

export function App() {
  const mountRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<BalloonScene | null>(null)
  const [material, setMaterial] = useState<BalloonMaterial>('rainbow')
  const [captureState, setCaptureState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [isClearing, setIsClearing] = useState(false)

  useEffect(() => {
    if (!mountRef.current) return
    const scene = new BalloonScene(mountRef.current)
    sceneRef.current = scene
    return () => {
      scene.dispose()
      sceneRef.current = null
    }
  }, [])

  const selectMaterial = (next: BalloonMaterial) => {
    setMaterial(next)
    sceneRef.current?.setMaterial(next)
  }

  const clearCanvas = () => {
    setIsClearing(true)
    sceneRef.current?.clear()
    window.setTimeout(() => setIsClearing(false), 620)
  }

  const captureCanvas = async () => {
    if (!sceneRef.current || captureState === 'saving') return
    setCaptureState('saving')
    const saved = await sceneRef.current.capture()
    setCaptureState(saved ? 'saved' : 'idle')
    if (saved) window.setTimeout(() => setCaptureState('idle'), 1300)
  }

  return (
    <main className="app-shell">
      <div ref={mountRef} className="scene-mount" />

      <div className="controls controls--materials" role="group" aria-label="Balloon color">
        {materials.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`material-swatch material-swatch--${item.id}`}
            aria-label={item.label}
            aria-pressed={material === item.id}
            title={item.label}
            onClick={() => selectMaterial(item.id)}
          >
            <span className="swatch-glint" aria-hidden="true" />
            {material === item.id && <Check size={17} weight="bold" aria-hidden="true" />}
          </button>
        ))}
      </div>

      <div className="controls controls--actions" role="group" aria-label="Canvas actions">
        <button
          type="button"
          className={`action-button ${isClearing ? 'is-spinning' : ''}`}
          aria-label="Clear canvas"
          title="Clear canvas"
          onClick={clearCanvas}
        >
          <ArrowClockwise size={27} weight="bold" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`action-button ${captureState === 'saved' ? 'is-saved' : ''}`}
          aria-label={captureState === 'saved' ? 'Artwork saved' : 'Save artwork as PNG'}
          title="Save artwork as PNG"
          onClick={captureCanvas}
        >
          {captureState === 'saved' ? (
            <DownloadSimple size={27} weight="fill" aria-hidden="true" />
          ) : (
            <Camera size={27} weight={captureState === 'saving' ? 'duotone' : 'bold'} aria-hidden="true" />
          )}
        </button>
      </div>

      <div className={`capture-flash ${captureState === 'saved' ? 'is-visible' : ''}`} aria-hidden="true" />
      <p className="sr-only" aria-live="polite">
        {captureState === 'saved' ? 'Artwork downloaded as a PNG.' : ''}
      </p>
    </main>
  )
}
