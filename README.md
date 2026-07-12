# BalloonDraw2

BalloonDraw2 is a full-frame Codefair web app where pointer, pen, and touch strokes inflate into reflective metallic foil balloons. Finished balloons bob gently, collide with one another, and can be captured as a clean PNG.

## Experience

- Draw freehand lines, letters, numbers, and symbols.
- Switch between gold, silver, and holographic rainbow foil.
- See idle prompts made from floating balloon characters.
- Clear the ephemeral canvas or download the artwork without the controls.
- Use the app across desktop and mobile layouts with reduced-motion support.

## Stack

- Vite, React, and TypeScript
- Three.js physical rendering
- Matter.js collision physics
- Plain CSS and Phosphor Icons
- Vitest and Oxlint
- Vercel static deployment

## Development

```bash
npm install
npm run dev
```

Before finishing a change, run:

```bash
npm run lint
npm run check
npm run test
npm run build
```

The repository is connected to Vercel Git deployments, so pull requests receive preview deployments automatically.
