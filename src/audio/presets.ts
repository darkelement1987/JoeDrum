import {
  DrumEngineType,
  KitPreset,
  PatternVariation,
  StepData,
  TRACK_IDS,
  TrackId,
  TrackParams,
  VARIATION_KEYS,
  VariationKey,
} from '../types/synth';

export function normalizeEngine(raw: string): DrumEngineType {
  if (raw === 'tr-606' || raw === 'tr-808' || raw === 'tr-909' || raw === 'fm-perc') {
    return raw;
  }
  if (raw === '808-fm') return 'tr-808';
  if (raw === '909-fm') return 'tr-909';
  if (raw === 'punch-fm') return 'tr-606';
  return 'fm-perc';
}

export function createEmptyStep(): StepData {
  return {
    active: false,
    velocity: 0.85,
    subSteps: 1,
    probability: 100,
    accent: false,
  };
}

function makeSteps(
  activeIndices: number[],
  options?: {
    vel?: Record<number, number>;
    sub?: Record<number, 1 | 2 | 3 | 4>;
    prob?: Record<number, number>;
    accent?: number[];
    motion?: Record<number, StepData['motion']>;
  }
): StepData[] {
  return Array.from({ length: 16 }, (_, idx) => {
    const active = activeIndices.includes(idx);
    return {
      active,
      velocity: options?.vel?.[idx] ?? 0.85,
      subSteps: options?.sub?.[idx] ?? 1,
      probability: options?.prob?.[idx] ?? 100,
      accent: options?.accent?.includes(idx) ?? false,
      motion: options?.motion?.[idx],
    };
  });
}

function makeEmptyVariation(): PatternVariation {
  const steps = {} as Record<TrackId, StepData[]>;
  const fillSteps = {} as Record<TrackId, StepData[]>;
  for (const id of TRACK_IDS) {
    steps[id] = Array.from({ length: 16 }, () => createEmptyStep());
    fillSteps[id] = Array.from({ length: 16 }, () => createEmptyStep());
  }
  return {
    steps,
    fillSteps,
    accentSteps: Array.from({ length: 16 }, () => false),
  };
}

function fillAllVariations(
  baseA: PatternVariation,
  overrides?: Partial<Record<VariationKey, Partial<PatternVariation>>>
): Record<VariationKey, PatternVariation> {
  const result = {} as Record<VariationKey, PatternVariation>;
  for (const key of VARIATION_KEYS) {
    if (key === 'A') {
      result[key] = baseA;
    } else if (overrides?.[key]) {
      result[key] = {
        steps: overrides[key]!.steps ?? cloneStepsMap(baseA.steps),
        fillSteps: overrides[key]!.fillSteps ?? cloneStepsMap(baseA.fillSteps),
        accentSteps: overrides[key]!.accentSteps ?? [...baseA.accentSteps],
      };
    } else {
      result[key] = makeEmptyVariation();
    }
  }
  return result;
}

export function cloneStepsMap(
  map: Record<TrackId, StepData[]>
): Record<TrackId, StepData[]> {
  const next = {} as Record<TrackId, StepData[]>;
  for (const id of TRACK_IDS) {
    next[id] = map[id].map((s) => ({
      ...s,
      motion: s.motion ? { ...s.motion } : undefined,
    }));
  }
  return next;
}

export function clonePreset(preset: KitPreset): KitPreset {
  const variations = {} as Record<VariationKey, PatternVariation>;
  for (const key of VARIATION_KEYS) {
    const v = preset.variations[key];
    variations[key] = {
      steps: cloneStepsMap(v.steps),
      fillSteps: cloneStepsMap(v.fillSteps),
      accentSteps: [...v.accentSteps],
    };
  }
  return {
    ...preset,
    tracks: preset.tracks.map((t) => ({ ...t, engine: normalizeEngine(t.engine) })),
    fx: { ...preset.fx },
    variations,
  };
}

function baseTracks(custom: Partial<Record<TrackId, Partial<TrackParams>>>): TrackParams[] {
  const defaults: TrackParams[] = [
    {
      id: 'BD',
      name: 'Kick (BD)',
      shortLabel: 'BD',
      midiNote: 36,
      engine: 'tr-808',
      tune: 42,
      decay: 68,
      color: 30,
      drive: 0,
      level: 94,
      pan: 0,
      reverbSend: 0,
      delaySend: 0,
      muted: false,
      solo: false,
      lastStep: 16,
      colorHex: '#F97316',
      pitchEnvAmt: 70,
      opRatio: 32,
      opFeedback: 18,
      lfoDepth: 0,
      lfoRate: 25,
      lfoTarget: 'color',
    },
    {
      id: 'SD',
      name: 'Snare (SD)',
      shortLabel: 'SD',
      midiNote: 38,
      engine: 'tr-808',
      tune: 50,
      decay: 44,
      color: 62,
      drive: 0,
      level: 80,
      pan: 0,
      reverbSend: 0,
      delaySend: 0,
      muted: false,
      solo: false,
      lastStep: 16,
      colorHex: '#F59E0B',
      pitchEnvAmt: 48,
      opRatio: 48,
      opFeedback: 24,
      lfoDepth: 0,
      lfoRate: 30,
      lfoTarget: 'color',
    },
    {
      id: 'LT',
      name: 'Low Tom (LT)',
      shortLabel: 'LT',
      midiNote: 41,
      engine: 'tr-808',
      tune: 44,
      decay: 46,
      color: 40,
      drive: 0,
      level: 72,
      pan: -18,
      reverbSend: 0,
      delaySend: 0,
      muted: false,
      solo: false,
      lastStep: 16,
      colorHex: '#EAB308',
      pitchEnvAmt: 56,
      opRatio: 42,
      opFeedback: 20,
      lfoDepth: 0,
      lfoRate: 40,
      lfoTarget: 'tune',
    },
    {
      id: 'HC',
      name: 'Clap / Rim (HC)',
      shortLabel: 'HC',
      midiNote: 39,
      engine: 'tr-808',
      tune: 50,
      decay: 48,
      color: 60,
      drive: 0,
      level: 68,
      pan: 16,
      reverbSend: 0,
      delaySend: 0,
      muted: false,
      solo: false,
      lastStep: 16,
      colorHex: '#EF4444',
      pitchEnvAmt: 18,
      opRatio: 68,
      opFeedback: 36,
      lfoDepth: 0,
      lfoRate: 20,
      lfoTarget: 'color',
    },
    {
      id: 'CH',
      name: 'Closed Hat (CH)',
      shortLabel: 'CH',
      midiNote: 42,
      engine: 'tr-808',
      tune: 50,
      decay: 26,
      color: 65,
      drive: 0,
      level: 66,
      pan: -12,
      reverbSend: 0,
      delaySend: 0,
      muted: false,
      solo: false,
      lastStep: 16,
      colorHex: '#38BDF8',
      pitchEnvAmt: 8,
      opRatio: 82,
      opFeedback: 50,
      lfoDepth: 0,
      lfoRate: 50,
      lfoTarget: 'decay',
    },
    {
      id: 'OH',
      name: 'Open Hat (OH)',
      shortLabel: 'OH',
      midiNote: 46,
      engine: 'tr-808',
      tune: 50,
      decay: 56,
      color: 64,
      drive: 0,
      level: 60,
      pan: 14,
      reverbSend: 0,
      delaySend: 0,
      muted: false,
      solo: false,
      lastStep: 16,
      colorHex: '#A3E635',
      pitchEnvAmt: 8,
      opRatio: 80,
      opFeedback: 46,
      lfoDepth: 0,
      lfoRate: 35,
      lfoTarget: 'color',
    },
  ];
  return defaults.map((t) => ({ ...t, ...(custom[t.id] ?? {}) }));
}

export const KIT_PRESETS: KitPreset[] = [
  {
    id: 'tr-808-kit',
    name: 'TR-808 Electro',
    description: 'Authentieke TR-808 sub-kick, dubbele-resonator snare, 3-burst clap en Schmitt-trigger hats.',
    bpm: 118,
    swing: 54,
    tracks: baseTracks({
      BD: { engine: 'tr-808', tune: 38, decay: 76, color: 22, drive: 0 },
      SD: { engine: 'tr-808', tune: 50, decay: 46, color: 66, drive: 0 },
      LT: { engine: 'tr-808', tune: 42, decay: 52, color: 36, drive: 0 },
      HC: { engine: 'tr-808', tune: 52, decay: 50, color: 64, drive: 0 },
      CH: { engine: 'tr-808', tune: 50, decay: 22, color: 66, drive: 0 },
      OH: { engine: 'tr-808', tune: 50, decay: 60, color: 66, drive: 0 },
    }),
    fx: {
      drive: 0,
      reverbMix: 0,
      reverbDecay: 42,
      delayMix: 0,
      delayTime: 38,
      delayFeedback: 0,
      filterCutoff: 0,
      masterVolume: 84,
    },
    variations: fillAllVariations(
      {
        steps: {
          BD: makeSteps([0, 3, 6, 10], { accent: [0, 10] }),
          SD: makeSteps([4, 12], { accent: [4, 12] }),
          LT: makeSteps([2, 7, 13, 15], {
            prob: { 7: 70, 15: 60 },
            motion: { 13: { tune: 66 }, 15: { tune: 30 } },
          }),
          HC: makeSteps([4, 11, 14], { prob: { 11: 65 } }),
          CH: makeSteps([0, 2, 4, 6, 8, 9, 10, 12, 14, 15], {
            sub: { 15: 2 },
            vel: { 9: 0.55, 15: 0.65 },
          }),
          OH: makeSteps([2, 10, 14], { vel: { 2: 0.6, 10: 0.78, 14: 0.6 } }),
        },
        fillSteps: {
          BD: makeSteps([0, 4, 8, 12, 14], { accent: [0, 12] }),
          SD: makeSteps([4, 8, 10, 12, 13, 14, 15], {
            sub: { 14: 2, 15: 3 },
            vel: { 10: 0.7, 13: 0.75, 14: 0.85, 15: 0.95 },
          }),
          LT: makeSteps([9, 11, 13, 15], {
            motion: { 9: { tune: 74 }, 11: { tune: 58 }, 13: { tune: 42 }, 15: { tune: 28 } },
          }),
          HC: makeSteps([12, 14, 15]),
          CH: makeSteps([0, 2, 4, 6, 8]),
          OH: makeSteps([2, 6, 10]),
        },
        accentSteps: [true, false, false, false, true, false, false, false, false, false, true, false, true, false, false, false],
      },
      {
        B: {
          steps: {
            BD: makeSteps([0, 6, 8, 10, 14], { accent: [0, 8], prob: { 14: 75 } }),
            SD: makeSteps([4, 12, 15], { vel: { 15: 0.6 } }),
            LT: makeSteps([3, 5, 11, 13], { motion: { 3: { tune: 62 }, 11: { tune: 76 } } }),
            HC: makeSteps([4, 12]),
            CH: makeSteps([0, 1, 2, 4, 6, 7, 8, 10, 12, 13, 14], { sub: { 7: 2, 13: 3 } }),
            OH: makeSteps([6, 14]),
          },
        },
      }
    ),
  },
  {
    id: 'tr-909-kit',
    name: 'TR-909 Techno',
    description: 'Stevige TR-909 punch-kick met beater click, heldere 909-snare, 4-burst clap en frisse hats.',
    bpm: 132,
    swing: 50,
    tracks: baseTracks({
      BD: { engine: 'tr-909', tune: 46, decay: 58, color: 48, drive: 0 },
      SD: { engine: 'tr-909', tune: 54, decay: 44, color: 70, drive: 0 },
      LT: { engine: 'tr-909', tune: 40, decay: 48, color: 50, drive: 0 },
      HC: { engine: 'tr-909', tune: 56, decay: 46, color: 66, drive: 0 },
      CH: { engine: 'tr-909', tune: 54, decay: 20, color: 72, drive: 0 },
      OH: { engine: 'tr-909', tune: 54, decay: 62, color: 72, drive: 0 },
    }),
    fx: {
      drive: 0,
      reverbMix: 0,
      reverbDecay: 52,
      delayMix: 0,
      delayTime: 32,
      delayFeedback: 0,
      filterCutoff: 0,
      masterVolume: 84,
    },
    variations: fillAllVariations(
      {
        steps: {
          BD: makeSteps([0, 4, 8, 12], { accent: [0, 4, 8, 12] }),
          SD: makeSteps([4, 12]),
          LT: makeSteps([3, 7, 11, 14], {
            vel: { 3: 0.72, 7: 0.55, 11: 0.75, 14: 0.65 },
            prob: { 7: 65, 14: 80 },
            motion: { 3: { tune: 62 }, 11: { tune: 36 } },
          }),
          HC: makeSteps([4, 12], { vel: { 4: 0.7, 12: 0.8 } }),
          CH: makeSteps([0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15], {
            vel: { 0: 0.65, 1: 0.45, 3: 0.7, 4: 0.6, 5: 0.45, 7: 0.72 },
          }),
          OH: makeSteps([2, 6, 10, 14], { accent: [2, 6, 10, 14] }),
        },
        fillSteps: {
          BD: makeSteps([0, 4, 8, 10, 12, 14, 15], { accent: [0, 8, 12] }),
          SD: makeSteps([8, 10, 12, 13, 14, 15], {
            sub: { 14: 2, 15: 4 },
            motion: { 12: { tune: 48 }, 13: { tune: 56 }, 14: { tune: 66 }, 15: { tune: 74 } },
          }),
          LT: makeSteps([1, 5, 9, 13]),
          HC: makeSteps([4, 12, 14, 15]),
          CH: makeSteps([0, 2, 4, 6, 8, 10, 12, 14]),
          OH: makeSteps([2, 6]),
        },
        accentSteps: [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false],
      },
      {
        B: {
          steps: {
            BD: makeSteps([0, 4, 8, 12, 15], { prob: { 15: 70 } }),
            SD: makeSteps([4, 12, 14], { sub: { 14: 2 } }),
            LT: makeSteps([2, 6, 10, 14]),
            HC: makeSteps([4, 7, 12], { prob: { 7: 60 } }),
            CH: makeSteps([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], {
              sub: { 11: 2 },
            }),
            OH: makeSteps([2, 6, 10, 14]),
          },
        },
      }
    ),
  },
  {
    id: 'tr-606-kit',
    name: 'TR-606 Drumatix',
    description: 'Droge, houtachtige TR-606 kick, dunne snappy snare, rim-perc en legendarische sis-hats.',
    bpm: 126,
    swing: 53,
    tracks: baseTracks({
      BD: { engine: 'tr-606', tune: 52, decay: 36, color: 44, drive: 0 },
      SD: { engine: 'tr-606', tune: 54, decay: 34, color: 72, drive: 0 },
      LT: { engine: 'tr-606', tune: 48, decay: 32, color: 42, drive: 0 },
      HC: { engine: 'tr-606', tune: 52, decay: 26, color: 56, drive: 0 },
      CH: { engine: 'tr-606', tune: 52, decay: 18, color: 78, drive: 0 },
      OH: { engine: 'tr-606', tune: 52, decay: 54, color: 76, drive: 0 },
    }),
    fx: {
      drive: 0,
      reverbMix: 0,
      reverbDecay: 36,
      delayMix: 0,
      delayTime: 38,
      delayFeedback: 0,
      filterCutoff: 0,
      masterVolume: 84,
    },
    variations: fillAllVariations({
      steps: {
        BD: makeSteps([0, 4, 7, 10, 12], { accent: [0, 10] }),
        SD: makeSteps([4, 12, 15], { vel: { 15: 0.6 } }),
        LT: makeSteps([3, 6, 9, 14], {
          prob: { 6: 75, 14: 80 },
          motion: { 3: { tune: 66 }, 14: { tune: 38 } },
        }),
        HC: makeSteps([2, 8, 13]),
        CH: makeSteps([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], {
          vel: { 0: 0.9, 1: 0.45, 2: 0.72, 3: 0.45, 4: 0.9, 5: 0.45, 6: 0.72, 7: 0.45, 8: 0.9, 9: 0.45, 10: 0.72, 11: 0.45, 12: 0.9, 13: 0.45, 14: 0.72, 15: 0.55 },
        }),
        OH: makeSteps([6, 14], { accent: [6, 14] }),
      },
      fillSteps: {
        BD: makeSteps([0, 4, 8, 12, 14]),
        SD: makeSteps([4, 8, 10, 12, 14, 15], { sub: { 15: 3 } }),
        LT: makeSteps([1, 5, 9, 11, 13, 15]),
        HC: makeSteps([0, 4, 8, 12]),
        CH: makeSteps([0, 2, 4, 6, 8, 10, 12, 14]),
        OH: makeSteps([2, 10]),
      },
      accentSteps: [true, false, false, false, false, false, true, false, true, false, true, false, false, false, true, false],
    }),
  },
  {
    id: 'fm-6s-kit',
    name: 'FM-6S Industrial',
    description: 'Moderne 4-operator FM-percussie en metallische cowbell-klanken met polyritme.',
    bpm: 128,
    swing: 52,
    tracks: baseTracks({
      BD: { engine: 'fm-perc', tune: 38, decay: 60, color: 68, drive: 0, opFeedback: 48 },
      SD: { engine: 'fm-perc', tune: 50, decay: 52, color: 84, drive: 0, opRatio: 74 },
      LT: { engine: 'fm-perc', tune: 58, decay: 44, color: 86, drive: 0, lastStep: 12 },
      HC: { engine: 'fm-perc', tune: 70, decay: 56, color: 90, drive: 0, opRatio: 88 },
      CH: { engine: 'fm-perc', tune: 68, decay: 20, color: 86, drive: 0, lastStep: 12 },
      OH: { engine: 'fm-perc', tune: 58, decay: 64, color: 88, drive: 0 },
    }),
    fx: {
      drive: 0,
      reverbMix: 0,
      reverbDecay: 64,
      delayMix: 0,
      delayTime: 26,
      delayFeedback: 0,
      filterCutoff: 0,
      masterVolume: 84,
    },
    variations: fillAllVariations({
      steps: {
        BD: makeSteps([0, 4, 8, 11, 12], { accent: [0, 8], prob: { 11: 65 } }),
        SD: makeSteps([4, 12, 15], { prob: { 15: 75 } }),
        LT: makeSteps([0, 3, 6, 9, 10], {
          motion: { 3: { tune: 74 }, 9: { color: 96, tune: 40 } },
        }),
        HC: makeSteps([2, 7, 13], {
          prob: { 2: 80, 7: 55, 13: 75 },
          motion: { 2: { tune: 82 }, 13: { tune: 54 } },
        }),
        CH: makeSteps([0, 2, 3, 5, 6, 8, 10, 11], { sub: { 5: 2, 11: 3 } }),
        OH: makeSteps([6, 14], { prob: { 6: 75 } }),
      },
      fillSteps: {
        BD: makeSteps([0, 2, 4, 6, 8, 10, 12, 14]),
        SD: makeSteps([1, 5, 9, 12, 13, 14, 15], { sub: { 15: 4 } }),
        LT: makeSteps([0, 2, 4, 6, 8, 10]),
        HC: makeSteps([0, 4, 8, 12, 14]),
        CH: makeSteps([1, 3, 5, 7, 9, 11]),
        OH: makeSteps([4, 12]),
      },
      accentSteps: [true, false, false, false, false, false, false, false, true, false, false, true, false, false, false, false],
    }),
  },
];
