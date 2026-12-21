# GRID RIVALS
**Game Design Document & Technical Specification**  
**Version:** 0.1 · **Platform:** Desktop web browser · **Updated:** December 2026

## 1. Product vision
Grid Rivals is a modern, top-down 2D arcade racing game. The player races against three computer-controlled opponents on closed circuits. Its core appeal is accessible but skillful driving: acceleration, braking, cornering, drifting, racing lines, and overtaking.

**Design pillars:** Easy to learn, rewarding to master; clear competitive racing; immediate visual feedback; game rules independent of rendering; a maintainable foundation for future expansion.

| Category | v0.1 decision |
|---|---|
| Genre | Single-player competitive arcade racing |
| Camera | Smooth-following, top-down 2D |
| Race | Three laps, no time limit |
| Drivers | One player and three CPU opponents |
| Content | One car and one circuit, Coastal Speedway |
| Controls | Desktop keyboard |
| Goal | Finish in the best possible position |
| Mode | Quick Race only; no championship or multiplayer |

## 2. Player experience

### 2.1 Complete race flow
1. Open the game and select **Quick Race**.
2. View the available car and track, then start.
3. Four cars line up on the starting grid; countdown: **3–2–1–GO**.
4. Drive three laps, overtake opponents, and stay on the track.
5. The HUD displays position, lap, arcade speed, and race time.
6. At the finish, display standings, total time, lap times, and best lap.
7. Choose **Retry** or **Back to Menu**.

### 2.2 Controls
| Input | Action | Expected behavior |
|---|---|---|
| W / Up arrow | Accelerate | Gradual acceleration up to a maximum speed |
| S / Down arrow | Brake / reverse | Brake first; reverse only at low speed |
| A/D or Left/Right | Steer | Steering response depends on speed and grip |
| Space | Handbrake | Temporarily reduces rear grip for drifting |
| R | Recover car | Return near last safe position without gaining progress |
| Escape | Pause | Freeze simulation and timer; resume without a time jump |

### 2.3 Handling and racing expectations
- Vehicles have momentum and do not instantly change direction.
- Excessive cornering speed produces lateral slip; handbrake increases drifting.
- Off-road surfaces reduce grip and speed; track boundaries prevent uncontrolled escapes.
- CPU cars slow down before corners and complete legal laps.
- Barrier and vehicle collisions change movement reasonably without unrealistic acceleration.
- Race position reflects valid lap and track progress, not straight-line distance to the finish.

## 3. Visual direction
Use a clean, modern, stylized motorsport aesthetic with a readable top-down camera—not true isometric perspective. Aim for charcoal asphalt, clear curbs and lane markings, contrasting off-road areas, recognizable cars, soft shadows, subtle skid marks, tire smoke, and collision feedback. Distinguish CPU cars by color and keep the player car visually consistent.

| Element | Visual requirement |
|---|---|
| Track | Clear edges, visible finish line, curbs and obstacles |
| Cars | Recognizable body, orientation, wheels/shadow; no commercial art required |
| Camera | Smooth following without excessive shake or zoom |
| Feedback | Subtle sparks, smoke and skid marks, not overwhelming effects |
| HUD | Readable position, laps, time and speed at 1280×720 |
| Assets | Prefer original/procedural graphics; properly licensed local assets only |

For the initial release, prioritize original procedural shapes and sprites. Do not block implementation on illustrations, audio, or external downloads.

## 4. Version 0.1 scope

### 4.1 Required features
- Vite + React + strict TypeScript with Phaser 4.3.0; documented local setup.
- Main menu, race setup, race scene, pause overlay, and results screen.
- One closed circuit (**Coastal Speedway**) with a finish line and four ordered checkpoints.
- One controllable car with custom arcade acceleration, braking, steering, momentum, grip, handbrake drift, and low-speed reverse.
- Three CPU cars using route following and predictive corner braking.
- Starting countdown, valid laps, live standings, race timer, positions, and finish handling.
- Basic collisions with track edges and other cars.
- Stuck-car recovery that cannot skip checkpoints.
- Locally persisted best time and minimal settings.
- Unit tests; working `dev`, `build`, `typecheck`, `lint`, and `test` scripts; reproducible README.

### 4.2 Explicitly excluded from v0.1
Online multiplayer, accounts, backend services, external databases, championships, garage progression, vehicle unlocks, detailed damage, advanced tuning, track editor, replay system, dynamic weather, online leaderboards, touch controls, machine-learning opponents, remote APIs, and required commercial assets.

## 5. Race rules and configuration
| Parameter | Default | Notes |
|---|---|---|
| Laps | 3 | Configurable in a typed `RaceConfig` |
| Participants | 4 | Player + three CPU cars |
| Checkpoints | 4 plus finish | Must be crossed in order |
| Grid | 4 slots | No overlap; correct orientation |
| Start | 3–2–1–GO | Cars cannot move before GO |
| Standings | Valid laps + path progress | Reject shortcuts and reverse exploits |
| Timing | Simulation clock | Frozen when paused or finished |
| Results | Position and lap/total times | Store local best time |

**Lap validity:** A lap counts only after checkpoints **1 → 2 → 3 → 4** are crossed in the correct direction, followed by the finish line. Initial positioning must not create phantom laps. Recovery preserves the last legitimate progress and must never teleport a car forward for an advantage.

**Standings:** Project each car onto the sampled closed track centerline and combine route progress with completed valid laps. Update standings during racing; freeze final positions by finish-crossing order, with crossing time as a tie-breaker. Show the final ranking of all four cars.

## 6. Track design
Coastal Speedway is a closed asphalt circuit with flowing corners and at least one tight turn that rewards braking and drifting. Build it from a centerline and configurable width; use the same geometry for drawing, surface detection, legal progress, and CPU routes.

- Define approximately 16–24 control points for a reasonably sized circuit.
- Interpolate and sample a smooth closed centerline; derive both road edges.
- Draw asphalt, curbs, finish line and off-road areas with Phaser Graphics or original local assets.
- Define four checkpoint gates with position, normal and valid crossing direction.
- Place four non-overlapping grid slots near the finish.
- Keep the course readable with camera following and restrained zoom.

## 7. Arcade vehicle simulation
Implement a simplified physics model in **framework-independent TypeScript**. Phaser renders the resulting state; it does not own the authoritative driving rules. Prefer a fixed simulation step of **1/60 second**. Use game units rather than claiming real-world vehicle measurements.

Each car state should include position, heading, longitudinal and lateral velocity, angular velocity, drifting state, control inputs and last safe location. Normalize throttle, brake, steer and handbrake inputs and constrain them using typed vehicle configuration.

- Acceleration, braking, simplified drag and rolling resistance.
- Speed-dependent steering; prevent unnatural spinning while stopped.
- Lateral grip and slip; lower grip with handbrake or off-road driving.
- Track-edge and car-to-car collision detection, separation and reasonable speed loss.
- Numerical limits and guards against NaN or runaway velocity.
- Stable behavior across different rendering frame rates.

Optimize for consistent, enjoyable handling rather than strict realism. Keep all tuning values in a typed configuration module, not scattered magic numbers.

## 8. CPU opponents
Use traditional deterministic game algorithms—not machine learning. Each opponent follows sampled waypoints with speed-dependent look-ahead steering and a target speed based on upcoming track curvature.

- Brake *before* tight turns.
- Give three rivals modest profiles: cautious, balanced and fast.
- Avoid uncontrolled oscillation, unexplained stops and driving through boundaries.
- Recover stuck opponents at legal positions without creating shortcuts.
- Advanced tactical overtaking is a **future feature**, not required in v0.1.

## 9. Architecture
Use one frontend repository. React owns menus, HUD and overlays; Phaser owns scenes, rendering, camera and input; pure TypeScript modules own simulation, racing rules and opponent behavior. Do not trigger React renders every physics frame.

| Module | Responsibility |
|---|---|
| `src/core/physics` | Vehicle state, integration, grip, friction, collisions |
| `src/core/track` | Track geometry, surface, progress, checkpoints |
| `src/core/race` | Countdown, lap timing, standings, finish rules |
| `src/core/ai` | Deterministic CPU controllers |
| `src/game` | Phaser scenes, rendering, camera, particles, input |
| `src/ui` | React menus, HUD, overlays, results |
| `src/shared` | Types, constants, pure helpers, event contracts |
| `src/storage` | Validated local best-time persistence |

```text
grid-rivals/
├── CLAUDE.md
├── docs/
│   ├── project-spec.md
│   ├── architecture.md
│   └── gameplay.md
├── public/assets/
├── src/
│   ├── core/{physics,track,race,ai}/
│   ├── game/{scenes,rendering,input}/
│   ├── ui/{screens,components}/
│   ├── shared/
│   ├── storage/
│   └── main.tsx
├── tests/
├── README.md
└── package.json
```

### 9.1 Simulation loop and UI communication
A single `GameController` owns the authoritative simulation. Accumulate frame delta and execute bounded fixed steps of ~16.67 ms. The renderer may interpolate between snapshots but must not modify physics. Send React coarse HUD snapshots (e.g., 5–10 updates per second) and discrete events for start, pause, finish and results.

### 9.2 Race state and persistence
Use explicit states: `menu → preRace → countdown → racing → paused / finished`. Prevent impossible transitions. Store only settings and best times in `localStorage`, using a versioned key, defensive parsing and sensible defaults. Do not store personal data.

## 10. Quality assurance

### 10.1 Automated tests
- Ten seconds of fixed-step simulation yield near-equivalent results when rendered at 30, 60 and 120 FPS.
- Finish-line crossing without the required checkpoints, or in reverse, never counts as a lap.
- Standings sort by valid completed laps and partial route progress.
- Pause freezes vehicles and race time; resume never applies accumulated idle delta.
- Acceleration, braking and handbrake affect speed/grip as intended.
- CPU target speed drops before sharp turns.
- Recovery cannot advance past uncleared checkpoints.
- Collisions never create NaN, infinite speed or permanent overlap.
- Best-time storage survives reload and handles malformed data safely.

### 10.2 Manual verification
- Start from a fresh launch and finish a three-lap race against three opponents.
- Test all keys, coasting, braking, drifting and reversing.
- Hit barriers and cars deliberately; check sensible collision/recovery behavior.
- Skip checkpoints intentionally; confirm invalid laps are rejected.
- Pause at high speed and resume without a sudden position jump.
- Retry and return to menu without duplicated scenes or event listeners.
- Check layout at 1280×720 and 1920×1080; no clipped HUD elements.

## 11. v0.1 acceptance criteria
- `npm install` works from the committed lockfile; `npm run dev` starts the game.
- `npm run build`, `npm run typecheck`, `npm run lint`, and `npm test` pass.
- The player can complete a full three-lap race against three CPU opponents.
- Lap validity, standings and timing work for every car.
- Acceleration, braking and drifting feel understandable and consistent.
- No critical console errors or frequent freezes in a complete race.
- No accounts, remote APIs, Docker, dedicated GPU or runtime internet are required.
- README explains installation, controls, architecture, scripts, current features and limitations.
- Repository contains only shareable code/assets and no secrets.

## 12. Suggested implementation sequence
| Phase | Working deliverable | Verification |
|---|---|---|
| A — Foundations | Tooling, Phaser scene, fixed-step loop, controllable car | Drive on a test surface |
| B — Track and laps | Circuit, boundaries, finish and checkpoints | Complete three valid timed laps |
| C — Opponents | Three CPU cars and collisions | Full race with accurate positions |
| D — Experience | Menus, countdown, HUD, pause and results | Play from launch to finish |
| E — Stabilization | Tests, basic accessibility, scripts, docs | Passing checks and manual playtest |

Implement and review testable increments. Assess handling, difficulty and visuals by **playing**, not only by inspecting code or screenshots.

## 13. Future features (not part of v0.1)
| Feature | Description |
|---|---|
| Deeper driving physics | Tire/surface variation, simplified wear and tuning |
| Smarter opponents | Tactical overtaking, position defense, driving mistakes and driver styles |
| Championships | Race calendars, points, tournaments and persistent standings |
| Garage | More cars, attributes, cosmetic customization and upgrades |
| Track editor | Visual construction, validation and map export |
| Replays | Deterministic recording, playback and camera controls |
| Non-ML difficulty | Adjustable classic AI profiles and balancing |
| Diagnostics | Local simulation telemetry and performance tools |
| Accessibility and input | Controller support, touch input and accessibility options |

## 14. Implementation notes
Target **Phaser 4.3.0** as specified for this project, but verify compatibility with installed dependencies and APIs. Some official React/TypeScript Phaser templates target Phaser 3; do not assume their APIs work unchanged in Phaser 4. Start from a clean Vite + React + TypeScript project and integrate the pinned Phaser version deliberately.

Official references:
- Phaser release notes: https://phaser.io/download/release/v4.3.0
- Phaser installation: https://phaser.io/oss/docs/phaser/getting-started/installation
- React/TypeScript template (verify Phaser version): https://github.com/phaserjs/template-react-ts

**Development guidance:** The initial version must be genuinely playable, not just a scaffold. Keep implementation incremental, review changes, run checks, and document limitations honestly. All future features are optional product directions and must not be implemented unless requested.
