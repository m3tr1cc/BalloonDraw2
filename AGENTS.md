# AGENTS.md

## Project identity

BalloonDraw2 is a customer-facing Codefair project: a full-frame interactive drawing canvas where every completed mark inflates into a reflective metallic foil balloon. Treat this repository as production application code, not a disposable prototype, landing page, or visual-only mock.

## Core stack

Use this stack unless a task explicitly changes it:

- Vite
- React
- TypeScript
- Three.js
- Matter.js
- Plain CSS
- Vitest
- Vercel static deployment

Do not migrate to Next.js, add a backend, add authentication, introduce a database, or add a heavy UI framework unless the task explicitly requires it. Use Phosphor Icons for standard UI icons and keep dependencies focused.

## Product behavior

This is a real interactive app. Never ship fake drawing, placeholder balloon rendering, decorative controls that do nothing, or UI that implies unavailable behavior.

- The app fills the Codefair frame with a black WebGL canvas.
- Pointer, pen, and touch strokes become enclosed, plump metallic balloons.
- Gold, silver, and rainbow foil selections must remain visually distinct.
- Balloons bob gently and collide without visually occupying the same space.
- Idle prompts use the same balloon language and disappear as soon as drawing begins.
- Clear and artwork-only PNG capture must remain functional.
- Scene state is ephemeral and resets on refresh.

## Supabase migrations

For every task, explicitly check whether the change requires a Supabase schema, RLS, seed, function, trigger, or policy migration.

If a migration is needed:

- create a real migration in the repository's migrations directory
- push it to the linked Supabase project before finishing
- verify application code against the deployed schema and policies
- include migration status in the final handoff

Do not leave required database work as TODOs, manual dashboard edits, or unapplied migration files. BalloonDraw2 currently has no backend and requires no Supabase migration.

## Required checks

Before finishing every task, run:

```bash
npm run lint
npm run check
npm run test
npm run build
```

Also verify affected user-facing behavior in a real browser at desktop and mobile sizes, check the console, and respect `prefers-reduced-motion`.

## Pull request handoff

Every task must end in a pull request. After checks and task-specific browser verification pass, commit only the intended files, push the task branch, open or update a PR, and verify its Vercel preview. A task is not complete until the PR exists.
