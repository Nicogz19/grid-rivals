# Grid Rivals — architecture notes (v0.1)

## Layers and dependency direction

```
ui (React)  ──►  game/bridge  ◄──  game (Phaser)  ──►  core (pure TS)
   │                                                  ▲
   └──────────────► storage, core types ──────────────┘
```

- `src/core` imports nothing from Phaser, React or the DOM. All race rules live
  here, and every test in `tests/` runs against it in Node.
- `src/game` creates and renders one `RaceSimulation`. It reads simulation state
  and never writes physical state.
- `src/ui` talks to the game only through `GameBridge`. Commands go down
  (`pause`, `resume`, `restart`); events and HUD snapshots come up.

## The simulation loop

1. `RaceScene.update(time, delta)` passes the frame delta to `FixedStepClock`.
2. The clock returns 0–5 whole steps. It clamps the accumulated time, so a
   stalled tab cannot cause a burst of catch-up steps.
3. For each step: sample the keyboard (`KeyboardInput.sample(dt)`), then
   `sim.step(input)`, then spawn the visual effects from that step.
4. After the steps, the scene drains `sim.drainEvents()`, turns them into
   effects (sparks, shake) and forwards the relevant ones to React.
5. Cars are drawn at `lerp(prev, current, clock.alpha)`.
6. Every 100 ms the scene sends `sim.getHudSnapshot()` to React.

When paused, the simulation ignores `step()` and the clock is reset on resume,
so time spent paused never turns into steps.

## Race phase state machine

`menu → preRace → countdown → racing → finished`, with `paused` reachable from
`countdown` and `racing`. The allowed transitions live in
`core/race/racePhase.ts`. `RaceSimulation` enforces them (an illegal transition
throws), and `App` uses the same table for screen changes. The simulation keeps
stepping in `finished` so rivals can complete the race. The player's car is
driven by the autopilot at that point, and the player's race clock is frozen.

## Lap legality

Each car has `nextGate` (0–3 = checkpoints, 4 = finish line). Every movement
segment from the previous to the current position is checked against:

- the **expected gate** crossed forwards: advance, or complete a lap at the finish;
- the **last passed gate** crossed backwards: revoke it. Reversing over the
  finish line undoes the lap just completed.

All other crossings are ignored. Each gate spans the full width between the
barriers, so it cannot be driven around. Different parts of the circuit are
always more than twice the barrier offset apart (a test checks this), so the
infield cannot be cut either.

**Race progress** is `laps × length + legal lap distance`. The legal distance is
the car's distance along the centerline, clamped to the stretch between its
last passed gate and its next gate. A car can never be ranked ahead of a gate
it hasn't crossed.

**Recovery** (R, or automatic for stuck CPU cars) places the car on the
centerline 60 units behind its legal position. It is never placed ahead of that
position and never behind the last gate passed. The teleport is not checked
against gates, the car is held still for 1 s, and it ignores car contact for
2 s.

## Physics model

`stepVehicle` splits world velocity into forward and lateral parts along the
heading. Engine force and quadratic drag (derived so that full throttle
settles exactly at `topSpeed`) act on the forward part. Rolling resistance,
coasting drag and the handbrake only pull speed toward zero. Tyre grip removes
lateral velocity up to `lateralGrip` units/s²; beyond that the car slides. The
yaw rate follows `steer × maxYawRate × authority(speed)`, where authority is 0
at standstill. The handbrake lowers grip and boosts yaw. Velocity is rebuilt
with the old heading before the body rotates, so turning faster than the tyres
allow shows up as drift on the next step.

Car-to-car contacts are equal-mass circle impulses with restitution < 1:
momentum is conserved and kinetic energy can only decrease. Barrier contacts
push the car back inside, reflect the outward velocity with restitution 0.25
and scrub the tangential velocity. Neither kind of contact can speed a car up.

## AI

`AiDriver` does pure-pursuit steering toward a look-ahead point (base + speed ×
factor) on a slightly offset line. Its target speed is
`min over the braking horizon of sqrt(v_corner² + 2·decel·d)`, with
`v_corner = sqrt(corneringAccel / |curvature|)`. The three profiles differ in
top-speed fraction, cornering budget, braking assumption and line offset.
Traffic handling is minimal: behind a slower car directly ahead, the AI shifts
to the side with more room and caps its speed. The simulation auto-recovers CPU
cars that are stationary for 2.5 s, make no progress for 6 s, or drive the
wrong way for 2 s.

## Rendering notes (Phaser 4.3)

- `import Phaser from 'phaser'`, `new Phaser.Game({ type: AUTO, scale: FIT })`
  at 1920×1080, and `game.scene.add(key, RaceScene, true, data)`. These APIs
  were checked against the installed 4.3.0 typings and source.
- The static circuit is drawn with Graphics into an off-display-list object,
  then baked into ≤2048 px `RenderTexture` tiles (`rt.draw(g, -x, -y).render()`).
  In v4, draws are queued until `render()`, which is synchronous. Trees are
  `Image`s from one generated texture.
- Cleanup: bridge and game-event listeners are removed on both scene
  `SHUTDOWN` (restart) and `DESTROY`. `game.destroy()` only emits `DESTROY`.
  `GameCanvas` destroys the game when the race screen unmounts.
