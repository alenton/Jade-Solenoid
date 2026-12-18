export const LEVELS = [
  {
    id: 1,
    name: 'Outer Courtyard',
    subtitle: 'Solenoid Onboarding',
    solenoids: [{ x: 640, y: 280, nodeCount: 2 }],
    sequenceLength: 3,
    beatInterval: 0.9,
    timingWindowMs: 250,
    allowPolarity: false,
    allowHold: false,
    counterweights: [],
    shadowEnabled: false,
  },
  {
    id: 2,
    name: 'Lotus Causeway',
    subtitle: 'Counterweight Intro',
    solenoids: [{ x: 640, y: 280, nodeCount: 3 }],
    sequenceLength: 4,
    beatInterval: 0.82,
    timingWindowMs: 220,
    allowPolarity: false,
    allowHold: false,
    counterweights: [
      { x: 300, y: 470, stressRate: 0.018, vx: 0, vy: 0 },
    ],
    shadowEnabled: false,
  },
  {
    id: 3,
    name: 'Bronze Bell Pavilion',
    subtitle: 'Dual Assemblies',
    solenoids: [
      { x: 400, y: 260, nodeCount: 3 },
      { x: 880, y: 260, nodeCount: 3 },
    ],
    sequenceLength: 4,
    beatInterval: 0.74,
    timingWindowMs: 200,
    allowPolarity: false,
    allowHold: false,
    counterweights: [
      { x: 280, y: 480, stressRate: 0.022, vx: 0, vy: 0 },
      { x: 1000, y: 480, stressRate: 0.022, vx: 0, vy: 0 },
    ],
    shadowEnabled: false,
  },
  {
    id: 4,
    name: 'Whispering Bamboo Terrace',
    subtitle: 'Shadow Awakening',
    solenoids: [{ x: 640, y: 280, nodeCount: 4 }],
    sequenceLength: 5,
    beatInterval: 0.68,
    timingWindowMs: 180,
    allowPolarity: false,
    allowHold: false,
    counterweights: [
      { x: 280, y: 480, stressRate: 0.024, vx: 0, vy: 0 },
      { x: 1000, y: 210, stressRate: 0.024, vx: 0, vy: 0 },
    ],
    shadowEnabled: true,
  },
];

export function getLevelConfig(index) {
  const safeIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
  return LEVELS[safeIndex];
}
