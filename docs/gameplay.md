# Grid Rivals — gameplay rules (v0.1)

## Quick Race

- One player and three CPU rivals: **Nova Vance** (Fast), **Iker Sol**
  (Balanced) and **Mara Quill** (Cautious).
- Grid order: Nova on pole, then Iker, then Mara. The player starts 4th.
- 3 laps of Coastal Speedway. Nobody moves until GO.
- The race clock starts at GO and only advances with the simulation, so pausing
  stops it.

## Laps and checkpoints

- A lap counts when the car crosses checkpoints 1, 2, 3 and 4 in order, in the
  driving direction, and then the finish line.
- Crossing the start line at the start does not count as a lap.
- Skipped or out-of-order checkpoints are ignored. If you miss one, turn back
  and cross it.
- Reversing back over the last checkpoint (or the finish line) undoes it.

## Positions

- Live position = completed legal laps, then distance along the route within
  the current legal stretch.
- Cars that have finished are ranked by the order in which they crossed the
  line, and that order is frozen.

## Recovery

- **R** puts your car back on the racing line at (or slightly behind) your last
  legal position, facing the right way.
- Penalty: the car is held still for 1 second and lets other cars pass through
  it for 2 seconds.
- If you are pinned with a pedal pressed and barely moving for 4 seconds, the
  game recovers the car for you. Stuck CPU cars are recovered automatically.

## Surfaces

- **Asphalt** (including curbs): full grip and speed.
- **Grass run-off**: about 45% top speed and 55% grip.
- **Barriers** keep cars on the circuit. Impacts bounce softly and scrub speed;
  they never speed a car up.

## Results and records

- The results screen shows finishing order, gaps to the winner, each car's best
  lap and your lap times.
- Your best race time and best lap are saved locally. A "New record" badge
  appears when you beat them.
