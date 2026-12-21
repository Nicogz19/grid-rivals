# Grid Rivals

A top-down 2D arcade racing game for desktop browsers. You race one car against
three CPU rivals for three laps of **Coastal Speedway**, an original circuit drawn
entirely in code.

Built with TypeScript (strict), React 19, Vite and **Phaser 4.3.0**. No backend,
no network requests at runtime and no third-party artwork.

## Quick start

Requirements: Node.js 20+ (developed with Node 24) and a desktop browser with WebGL.

```bash
npm install        # uses the committed package-lock.json
npm run dev        # http://localhost:5173
```

Production build:

```bash
npm run build      # typecheck + bundle into dist/
npm run preview    # serve dist/ locally
```

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake, then reverse when (almost) stopped |
| A / D or ← / → | Steer (authority grows with speed; a stopped car cannot turn) |
| Space | Handbrake: less rear grip and more rotation, for drifting |
| R | Recover the car onto the track (1 s penalty, never skips checkpoints) |
| Esc | Pause / resume (the game also pauses when the window loses focus) |

You can use the menus without a mouse: ↑/↓ (or W/S) move focus, Enter or Space
activates the focused button, and Esc goes back from the setup screen.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | `tsc --noEmit` then `vite build` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | Strict TypeScript check of `src/` and `tests/` |
| `npm run lint` | ESLint (typescript-eslint + react-hooks) |
| `npm test` | Vitest, headless, runs the game-logic test suite once |
| `npm run test:watch` | Vitest in watch mode |

## What's playable (v0.1)

- **Full flow:** main menu → race setup (car, circuit, starting grid) → 3-2-1-GO
  countdown → three-lap race → results → retry or back to the menu.
- **Coastal Speedway:** a closed circuit built from 23 control points and
  sampled every 10 units. It has asphalt with curbs on the corners, grass
  run-off, barriers, a checkered start/finish line, four ordered checkpoints
  (cyan posts), four grid boxes, and a coastline with trees.
- **Driving:** arcade physics with momentum, speed-dependent steering, lateral
  grip that lets the car slide, handbrake drifts, slow reverse, and grass that
  slows you down and reduces grip.
- **Three CPU rivals** with Fast, Balanced and Cautious profiles. They follow the
  track, brake before tight corners, and steer around slower cars ahead.
- **Race rules:** laps only count through checkpoints 1→2→3→4→finish in the
  driving direction. Live positions use legal laps plus progress along the
  route. Finishing order is frozen as cars cross the line. The race clock runs
  on simulation time.
- **HUD:** position, lap, race time, current/best lap, speed, live standings,
  minimap, and wrong-way / off-track / recovering hints.
- **Feedback:** skid marks, tyre smoke, grass dust, sparks on impacts, and a
  light camera shake when you crash.
- **Collisions** with barriers and other cars. Recovery is automatic for stuck
  CPU cars and available on R for the player.
- **Best race time and best lap** are stored in `localStorage` under a
  versioned key and validated when loaded.
- **Screen sizes:** 16:9 layout, tested at 1280×720 and 1920×1080, with visible
  keyboard focus everywhere.

## Architecture

```
src/
  core/        Pure TypeScript rules. No Phaser, no React, no DOM.
    physics/   Vehicle model, typed tuning config, collision response
    track/     Spline → sampled centerline, projection, surfaces, gates, grid
    race/      Phase state machine, lap legality, progress, standings
    ai/        Look-ahead steering + curvature-based target speed, profiles
    fixedStep.ts       Fixed-timestep clock (60 Hz, bounded catch-up)
    raceSimulation.ts  The single authoritative simulation
    quickRace.ts       Quick Race configuration (track, grid, rivals)
  game/        Phaser 4: scene, rendering, camera, effects, keyboard input
    bridge.ts  Typed event channel between Phaser and React
  ui/          React screens (menu, setup, race), HUD and overlays
  storage/     Validated best-time persistence
  shared/      Math helpers and a typed event emitter
tests/         Vitest suites for the core and storage
docs/          Spec, architecture notes, gameplay rules
```

Key decisions (more detail in [docs/architecture.md](docs/architecture.md)):

- **One authoritative simulation.** `RaceSimulation` owns all physical and race
  state and only advances through `step()` at a fixed 1/60 s. It uses no wall
  clock and no randomness, so it is deterministic and easy to test headlessly.
- **Phaser renders and samples input; it doesn't decide rules.** The scene
  feeds keyboard input in, runs as many fixed steps as the frame time allows
  (at most 5 per frame), and draws cars interpolated between the last two
  steps. Phaser's physics engines are not used.
- **React gets coarse data only:** a HUD snapshot every 100 ms plus discrete
  events (phase, countdown, lap, finish) through `GameBridge`. React never
  re-renders per physics tick.
- **The same geometry everywhere.** Rendering, surface detection, barriers,
  checkpoints, race progress and the AI's racing line all come from one sampled
  centerline.
- **Static track art is baked** into a few render-texture tiles once per race.
  Phaser 4 re-processes Graphics commands every frame, so drawing the circuit
  live cost about 17 ms of JS per frame. Baked, it costs almost nothing.

## Tests

`npm test` runs 71 tests across 9 files:

| File | Covers |
| --- | --- |
| `lapTracker.test.ts` | Legal laps; skipped, out-of-order and reversed gates; no phantom lap at the start; revoking a lap by reversing over the line; finishing; legal progress clamping; recovery placement |
| `standings.test.ts` | Ordering by laps + progress, frozen finish order, tie-breaks |
| `simulation.test.ts` | Phase machine, countdown keeps cars still, pause freezes clock and cars, resume without time jump, full 4-car AI race, finish freezes the player clock, recovery cannot skip checkpoints, stuck-AI auto recovery |
| `fixedStep.test.ts` | Step accounting and clamping; 30/60/120 FPS rendering give identical states after 10 s; exact reproducibility |
| `vehicle.test.ts` | Acceleration to top speed, braking, reverse, no rotation when stopped, reverse steering, handbrake slip, grip recovery, grass, NaN/Infinity safety, no creep |
| `collision.test.ts` | Separation, no kinetic-energy gain, momentum conservation, stacked cars, no permanent overlap, wall bounce never adds speed |
| `ai.test.ts` | Target speed drops before the hairpin (and steadily toward the apex), profile differences, braking input, real slowdown in the race, no oscillation or leaving the asphalt |
| `track.test.ts` | Closed uniform centerline, gates/grid, minimum separation so the infield cannot be cut, corner radii, projection accuracy, surfaces, invalid definitions |
| `storage.test.ts` | Round trip, better-only updates, corrupted JSON, wrong versions/shapes, throwing storage |

## Known limitations

- **Cars collide as circles.** Side-by-side contact is less precise than with
  oriented boxes.
- **Basic AI.** The rivals have no overtaking tactics or defending. They follow
  a fixed lateral line and steer around slower cars directly ahead, so they can
  still bump each other or you.
- **One car, one track, keyboard only.** No gamepad, touch or audio.
- **The baked track texture uses about 43 MB of GPU memory.** If the browser
  loses the WebGL context, the baked tiles aren't rebuilt until the next race
  or retry.
- **Finished-player autopilot.** After you finish, your car drives on under AI
  control so the remaining rivals can finish and fill in the results.
- **Handling tuning comes from tests and short scripted sessions, not long
  play-testing.** Expect the drift feel and rival pace to need adjustment. All
  values are in `src/core/physics/vehicleConfig.ts` and
  `src/core/ai/aiProfiles.ts`.

## Possible future work (not implemented)

1. Oriented-box car collisions and deeper handling (tyre/surface models, weight transfer).
2. Smarter rivals: overtaking and defending lines, mistakes, difficulty levels.
3. Sound effects and engine audio.
4. Gamepad support and remappable controls.
5. More tracks, then a track editor with validation (separation, radii, gates).
6. Garage: multiple cars with stats and cosmetic choices.
7. Championships with points and persistent standings.
8. Deterministic replays (the fixed-step simulation already makes this feasible), ghost cars.
