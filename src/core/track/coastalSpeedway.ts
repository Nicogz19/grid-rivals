import type { TrackDefinition } from './trackTypes';

/**
 * Coastal Speedway — an original clockwise circuit: a long start/finish
 * straight along the shore, a fast sweeper, an S-section, a tight hairpin at
 * the far end (the main braking/drifting spot) and a flowing return leg.
 */
export const COASTAL_SPEEDWAY: TrackDefinition = {
  id: 'coastal-speedway',
  name: 'Coastal Speedway',
  controlPoints: [
    { x: 1300, y: 520 }, // start / finish line
    { x: 2000, y: 500 },
    { x: 2700, y: 520 },
    { x: 3250, y: 620 },
    { x: 3620, y: 900 }, // T1 fast right sweeper
    { x: 3720, y: 1300 },
    { x: 3540, y: 1680 },
    { x: 3120, y: 1880 },
    { x: 2700, y: 1800 }, // S-section
    { x: 2380, y: 1560 },
    { x: 2000, y: 1480 },
    { x: 1700, y: 1640 },
    { x: 1620, y: 2000 },
    { x: 1760, y: 2380 },
    { x: 1640, y: 2760 }, // hairpin entry
    { x: 1260, y: 2900 },
    { x: 900, y: 2720 },
    { x: 860, y: 2320 }, // hairpin exit
    { x: 700, y: 1880 },
    { x: 420, y: 1600 },
    { x: 330, y: 1180 },
    { x: 450, y: 780 },
    { x: 800, y: 560 },
  ],
  roadWidth: 170,
  runoffWidth: 90,
  sampleSpacing: 10,
  checkpointFractions: [0.2, 0.42, 0.62, 0.82],
  grid: {
    firstSlotBack: 70,
    slotGap: 60,
    lateralOffset: 38,
    slots: 4,
  },
};
