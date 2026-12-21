# Grid Rivals — Claude Code Instructions

Grid Rivals is a modern, top-down 2D competitive arcade racing game for desktop browsers.

## Source of truth
- Read `docs/project-spec.md` before implementing features or changing architecture.
- Treat the specification's **v0.1 scope** and acceptance criteria as the current product requirements.
- Future features in the specification are ideas, **not** part of the current implementation.

## Technology
- Strict TypeScript, React, Vite, Phaser 4.3.0, and Vitest.
- Verify Phaser APIs against the installed version; do not assume Phaser 3 templates are directly compatible.
- Keep the game playable offline after dependencies are installed.
- Do not add a backend, external APIs, accounts, Docker, or machine-learning systems.

## Architecture
- Keep simulation, vehicle physics, track geometry, lap validation, standings, and CPU driving logic in framework-independent `src/core` modules.
- Use Phaser for scenes, rendering, camera, effects and input.
- Use React for menus, HUD and results, without re-rendering every simulation tick.
- Maintain one authoritative fixed-step simulation and explicit race states.
- Prefer typed configuration and simple, maintainable interfaces.

## Working practices
- Inspect existing code before making changes; preserve functioning work.
- Implement features in small, verifiable increments.
- Do not silently expand the agreed scope or introduce unnecessary dependencies.
- Add or update automated tests for gameplay rules and edge cases.
- Run typecheck, lint, tests and build after relevant changes; fix failures.
- Do not claim browser gameplay was tested unless it actually was.
- Explain significant tradeoffs and report known limitations.
- Use only original or properly licensed assets; never commit secrets.

## Current goal
Deliver a complete **v0.1 Quick Race**: one circuit, one player car, three CPU opponents, three legal laps, arcade handling and drifting, collisions, standings, pause, results and a usable UI.

## Project commands
Use the scripts defined in `package.json`. Expected commands once implemented:
- `npm run dev`
- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run build`
