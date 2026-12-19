export type TrackId = 'BD' | 'SD' | 'LT' | 'HC' | 'CH' | 'OH';

export type DrumEngineType = 'tr-606' | 'tr-808' | 'tr-909' | 'fm-perc';

export type VariationKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';

export type Fm1Page =
  | 'HOME'
  | 'EDIT'
  | 'FX'
  | 'ENV'
  | 'LFO'
  | 'SEL'
  | 'ARP'
  | 'SEQ'
  | 'GLO';

export type AppView = 'simulator' | 'firmware' | 'midi';

export interface MotionLock {
  tune?: number;
  decay?: number;
  color?: number;
  drive?: number;
}

export interface StepData {
  active: boolean;
  velocity: number; // 0..1
  subSteps: 1 | 2 | 3 | 4; // ratchet/flam count
  probability: number; // 0..100 (%)
  accent: boolean;
  motion?: MotionLock;
}

export interface TrackParams {
  id: TrackId;
  name: string;
  shortLabel: string;
  midiNote: number;
  engine: DrumEngineType;
  tune: number; // 0..100 (mapped per track)
  decay: number; // 0..100
  color: number; // 0..100 (FM index / tone / ratio)
  drive: number; // 0..100 (attack / saturation)
  level: number; // 0..100
  pan: number; // -50..50
  reverbSend: number; // 0..100
  delaySend: number; // 0..100
  muted: boolean;
  solo: boolean;
  lastStep: number; // 1..16 polyrhythm length
  colorHex: string;
  // Extra FM-1 LFO / Env parameters exposed on ENV / LFO pages
  pitchEnvAmt: number; // 0..100
  opRatio: number; // 0..100
  opFeedback: number; // 0..100
  lfoDepth: number; // 0..100
  lfoRate: number; // 0..100
  lfoTarget: 'tune' | 'color' | 'decay';
}

export interface MasterFxParams {
  drive: number; // 0..100
  reverbMix: number; // 0..100
  reverbDecay: number; // 0..100
  delayMix: number; // 0..100
  delayTime: number; // 0..100 (synced 1/16 to 1/2)
  delayFeedback: number; // 0..100
  filterCutoff: number; // -50..50 (0 = open, <0 LPF, >0 HPF)
  masterVolume: number; // 0..100
}

export interface PatternVariation {
  steps: Record<TrackId, StepData[]>;
  fillSteps: Record<TrackId, StepData[]>;
  accentSteps: boolean[];
}

export interface KitPreset {
  id: string;
  name: string;
  description: string;
  bpm: number;
  swing: number;
  tracks: TrackParams[];
  fx: MasterFxParams;
  variations: Record<VariationKey, PatternVariation>;
}

export interface FirmwareConfig {
  deviceName: string;
  firmwareVersion: string;
  sampleRate: 44100 | 48000;
  blockSize: 64 | 128 | 256;
  defaultBpm: number;
  midiChannel: number; // 1..16
  keyLayout: 'tr-rec-16' | 'chromatic-pads' | 'split-perf';
  enableChokeGroup: boolean;
  enableMotionRec: boolean;
  enableSubSteps: boolean;
  enableProbability: boolean;
  softClipMaster: boolean;
  oledTheme: 'amber-dark' | 'phosphor-fm1' | 'mono-green';
}

export interface MidiLogEntry {
  id: number;
  time: string;
  direction: 'IN' | 'OUT';
  type: string;
  detail: string;
}

export interface FillSpeedOption {
  label: string;
  noteValue: string;
  /** Multiplier relative to 16th-note step rate (1 = 1/16, 2 = 1/32, 4 = 1/64). */
  multiplier: number;
}

export const FILL_SPEEDS: FillSpeedOption[] = [
  { label: '×0.5', noteValue: '1/8', multiplier: 0.5 },
  { label: '×1', noteValue: '1/16', multiplier: 1 },
  { label: '×1.5', noteValue: '1/16T', multiplier: 1.5 },
  { label: '×2', noteValue: '1/32', multiplier: 2 },
  { label: '×3', noteValue: '1/32T', multiplier: 3 },
  { label: '×4', noteValue: '1/64', multiplier: 4 },
];

export const TRACK_IDS: TrackId[] = ['BD', 'SD', 'LT', 'HC', 'CH', 'OH'];
export const VARIATION_KEYS: VariationKey[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
