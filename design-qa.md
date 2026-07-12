# BalloonDraw2 Design QA

- Source visual truth: `C:\Users\jleon\AppData\Local\Temp\codex-clipboard-cbd95439-43a9-467a-818f-d80e7f9ff526.png`
- Desktop implementation: `qa/implementation-desktop.png`
- Mobile implementation: `qa/implementation-mobile.png`
- Stroke implementation: `qa/stroke-inflation.png`
- Collision implementation: `qa/collision-state.png`
- Desktop viewport: 1440 × 1024
- Mobile viewport: 390 × 844
- State: empty-canvas idle prompt, selected rainbow material, completed freehand strokes, and two-balloon collision

## Full-view comparison evidence

The source and implementation were opened together at original resolution. Both use a pure black field with highly reflective foil forms, saturated rainbow/cyan/magenta/gold shifts, crisp specular highlights, dark crimp-like rims, visible creasing, and deep letter counters. The implementation intentionally adds only the requested corner controls and uses more negative space so the canvas remains drawable.

## Focused comparison evidence

- Material and form: freehand strokes in `qa/stroke-inflation.png` have rounded enclosed caps, shallow 3D depth, a perimeter seam, bright environment reflections, foil normal variation, and the same pink/cyan/gold color travel as the source.
- Idle lettering: `qa/implementation-desktop.png` uses individually rendered reflective characters with displaced faces, wrinkles, rim treatment, and mixed gold/silver/rainbow finishes.
- Responsive layout: `qa/implementation-mobile.png` keeps all five controls visible with 46px touch targets, no horizontal overflow, and a centered readable prompt.
- A separate crop was unnecessary because the full-resolution captures clearly show the controls, material highlights, crimp edges, creases, and letter forms.

## Findings

No actionable P0, P1, or P2 differences remain.

- Fonts and typography: app-specific copy only appears as dynamic balloon lettering; the heavy character shapes are legible, responsive, and visually consistent with foil party balloons.
- Spacing and layout: the canvas fills the frame, controls stay in the requested corners, and prompts retain generous drawing space at desktop and mobile sizes.
- Colors and tokens: black, gold, cool silver, and holographic rainbow remain distinct with sufficient control contrast and visible active states.
- Image quality and asset fidelity: the app uses real Three.js geometry and physical materials rather than placeholder imagery; edges are clean at the tested DPR cap.
- Copy and content: all 24 requested phrases are present and the tested phrases wrap without clipping.
- Icons and accessibility: Phosphor icons are optically aligned; controls have labels, focus states, pressed state, reduced-motion handling, and mobile-sized targets.

## Comparison history

### Pass 1

- P2: Synthetic pointer drags could return an empty `getCoalescedEvents()` array and collapse a long mark into a tap balloon.
- Fix: fall back to the originating pointer event whenever the coalesced array is empty.
- Post-fix evidence: `qa/stroke-inflation.png` shows a complete long curved stroke, and `qa/collision-state.png` shows two separate compound bodies resolving contact without overlap.
- P2: idle glyph faces read too flat beside the inflated source reference.
- Fix: added blurred displacement/bump maps, stronger face depth, brighter gold response, and retained the darker seam layer.
- Post-fix evidence: `qa/implementation-desktop.png` shows brighter rounded highlights and visible surface creasing.

## Primary interactions tested

- Idle prompt appears after inactivity and disappears on drawing.
- Gold, silver, and rainbow selection updates `aria-pressed` and the next balloon material.
- Long pointer strokes inflate into full foil tubes; adjacent strokes collide and separate.
- Clear animates scene objects out and resets the idle timer.
- Camera control completes artwork-only PNG generation and announces the saved state.
- Desktop and 390 × 844 mobile layouts have no overflow.
- Browser console checked after the final build: no errors or warnings.

## Follow-up polish

- P3: Character balloons are deliberately shallower than the photographed standalone glyphs so long prompts remain readable and performant; additional per-letter sidewall depth could be explored later.

final result: passed
