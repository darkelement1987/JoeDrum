import React, { useMemo, useRef, useState } from 'react';
import { KIT_PRESETS } from '../audio/presets';
import {
  DrumEngineType,
  FILL_SPEEDS,
  FirmwareConfig,
  Fm1Page,
  MasterFxParams,
  StepData,
  TRACK_IDS,
  TrackId,
  TrackParams,
  VARIATION_KEYS,
  VariationKey,
} from '../types/synth';
import { Fm1Display, KnobBinding } from './Fm1Display';
import { RotaryKnob } from './RotaryKnob';

interface Fm1HardwareViewProps {
  page: Fm1Page;
  onChangePage: (page: Fm1Page) => void;
  presetId: string;
  onLoadPreset: (presetId: string) => void;
  tracks: TrackParams[];
  selectedTrackId: TrackId;
  onSelectTrack: (id: TrackId, audition?: boolean) => void;
  onUpdateTrack: (id: TrackId, patch: Partial<TrackParams>, recordMotion?: boolean) => void;
  steps: Record<TrackId, StepData[]>;
  fillSteps: Record<TrackId, StepData[]>;
  accentSteps: boolean[];
  onToggleStep: (trackId: TrackId, stepIdx: number, isFill?: boolean) => void;
  onUpdateStep: (
    trackId: TrackId,
    stepIdx: number,
    patch: Partial<StepData>,
    isFill?: boolean
  ) => void;
  onToggleAccentStep: (stepIdx: number) => void;
  onClearAccentSteps: () => void;
  onRandomizeTrack: (trackId: TrackId) => void;
  stepLoop: { start: number; length: number };
  onChangeStepLoop: (loop: { start: number; length: number }) => void;
  fx: MasterFxParams;
  onUpdateFx: (patch: Partial<MasterFxParams>) => void;
  bpm: number;
  onChangeBpm: (bpm: number) => void;
  swing: number;
  onChangeSwing: (swing: number) => void;
  currentStep: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  motionRec: boolean;
  onToggleMotionRec: () => void;
  fillActive: boolean;
  onSetFill: (active: boolean) => void;
  perfMode: boolean;
  onTogglePerfMode: () => void;
  heldFillTracks: TrackId[];
  onStartPerfFill: (id: TrackId) => void;
  onStopPerfFill: (id: TrackId) => void;
  fillSpeedIdx: number;
  onChangeFillSpeedIdx: (idx: number) => void;
  fillVelocity: number;
  onChangeFillVelocity: (vel: number) => void;
  variation: VariationKey;
  onChangeVariation: (v: VariationKey) => void;
  onCycleVariation: () => void;
  onSaveLocal: () => void;
  onTriggerTrack: (id: TrackId) => void;
  onClearSelectedTrack: (isFill?: boolean) => void;
  firmwareConfig: FirmwareConfig;
  onUpdateFirmwareConfig: (patch: Partial<FirmwareConfig>) => void;
  saveNotice: string | null;
}

const FM1_ROW_1: { id: Fm1Page; label: string }[] = [
  { id: 'FX', label: 'FX' },
  { id: 'SEL', label: 'SEL' },
  { id: 'ENV', label: 'ENV' },
  { id: 'LFO', label: 'LFO' },
  { id: 'EDIT', label: 'EDIT' },
  { id: 'GLO', label: 'GLO' },
];

const FM1_ROW_2: { id: Fm1Page | 'SAVE' | 'PLAY' | 'REC'; label: string }[] = [
  { id: 'HOME', label: 'HOME' },
  { id: 'SAVE', label: 'SAVE' },
  { id: 'ARP', label: 'ARP' },
  { id: 'SEQ', label: 'SEQ' },
  { id: 'PLAY', label: 'PLAY' },
  { id: 'REC', label: 'REC' },
];

const ENGINE_ORDER: DrumEngineType[] = ['tr-606', 'tr-808', 'tr-909', 'fm-perc'];
const ENGINE_SHORT: Record<DrumEngineType, string> = {
  'tr-606': '606',
  'tr-808': '808',
  'tr-909': '909',
  'fm-perc': 'FM',
};

const LOOP_LENGTHS = [16, 8, 4, 2, 1];
const LFO_TARGETS: ('tune' | 'color' | 'decay')[] = ['tune', 'color', 'decay'];

const WHITE_KEYS: { stepIdx: number; note: string }[] = [
  { stepIdx: 0, note: 'F3' },
  { stepIdx: 1, note: 'G3' },
  { stepIdx: 2, note: 'A3' },
  { stepIdx: 3, note: 'B3' },
  { stepIdx: 4, note: 'C4' },
  { stepIdx: 5, note: 'D4' },
  { stepIdx: 6, note: 'E4' },
  { stepIdx: 7, note: 'F4' },
  { stepIdx: 8, note: 'G4' },
  { stepIdx: 9, note: 'A4' },
  { stepIdx: 10, note: 'B4' },
  { stepIdx: 11, note: 'C5' },
  { stepIdx: 12, note: 'D5' },
  { stepIdx: 13, note: 'E5' },
  { stepIdx: 14, note: 'F5' },
  { stepIdx: 15, note: 'G5' },
];

interface BlackKeySpec {
  id: string;
  note: string;
  afterWhiteIdx: number;
  role: 'track' | 'fill' | 'mute' | 'var' | 'hit' | 'clear';
  trackId?: TrackId;
  label: string;
}

const BLACK_KEYS: BlackKeySpec[] = [
  { id: 'fs3', note: 'F#3', afterWhiteIdx: 0, role: 'track', trackId: 'BD', label: 'BD' },
  { id: 'gs3', note: 'G#3', afterWhiteIdx: 1, role: 'track', trackId: 'SD', label: 'SD' },
  { id: 'as3', note: 'A#3', afterWhiteIdx: 2, role: 'track', trackId: 'LT', label: 'LT' },
  { id: 'cs4', note: 'C#4', afterWhiteIdx: 4, role: 'track', trackId: 'HC', label: 'HC' },
  { id: 'ds4', note: 'D#4', afterWhiteIdx: 5, role: 'track', trackId: 'CH', label: 'CH' },
  { id: 'fs4', note: 'F#4', afterWhiteIdx: 7, role: 'track', trackId: 'OH', label: 'OH' },
  { id: 'gs4', note: 'G#4', afterWhiteIdx: 8, role: 'fill', label: 'FILL' },
  { id: 'as4', note: 'A#4', afterWhiteIdx: 9, role: 'mute', label: 'MUTE' },
  { id: 'cs5', note: 'C#5', afterWhiteIdx: 11, role: 'var', label: 'VAR' },
  { id: 'ds5', note: 'D#5', afterWhiteIdx: 12, role: 'hit', label: 'HIT' },
  { id: 'fs5', note: 'F#5', afterWhiteIdx: 14, role: 'clear', label: 'CLR' },
];

export const Fm1HardwareView: React.FC<Fm1HardwareViewProps> = ({
  page,
  onChangePage,
  presetId,
  onLoadPreset,
  tracks,
  selectedTrackId,
  onSelectTrack,
  onUpdateTrack,
  steps,
  fillSteps,
  accentSteps,
  onToggleStep,
  onUpdateStep,
  onToggleAccentStep,
  onClearAccentSteps,
  onRandomizeTrack,
  stepLoop,
  onChangeStepLoop,
  fx,
  onUpdateFx,
  bpm,
  onChangeBpm,
  swing,
  onChangeSwing,
  currentStep,
  isPlaying,
  onTogglePlay,
  motionRec,
  onToggleMotionRec,
  fillActive,
  onSetFill,
  perfMode,
  onTogglePerfMode,
  heldFillTracks,
  onStartPerfFill,
  onStopPerfFill,
  fillSpeedIdx,
  onChangeFillSpeedIdx,
  fillVelocity,
  onChangeFillVelocity,
  variation,
  onChangeVariation,
  onCycleVariation,
  onSaveLocal,
  onTriggerTrack,
  onClearSelectedTrack,
  firmwareConfig,
  onUpdateFirmwareConfig,
  saveNotice,
}) => {
  const [editLayer, setEditLayer] = useState<'main' | 'fill'>('main');
  const [inspectedStepIdx, setInspectedStepIdx] = useState(0);
  const rollTimerRef = useRef<number | null>(null);

  const selectedTrack = tracks.find((t) => t.id === selectedTrackId) ?? tracks[0];
  const isFillLayer = editLayer === 'fill';
  const displayedSteps = isFillLayer ? fillSteps : steps;
  const activeTrackSteps = displayedSteps[selectedTrack.id];
  const inspectedStep = activeTrackSteps[inspectedStepIdx];
  const activeFillSpeed = FILL_SPEEDS[fillSpeedIdx] ?? FILL_SPEEDS[1];
  const isPerfFilling = perfMode && heldFillTracks.length > 0;

  const selectIdx = Math.max(0, TRACK_IDS.indexOf(selectedTrack.id));
  const presetIdx = Math.max(0, KIT_PRESETS.findIndex((p) => p.id === presetId));
  const engineIdx = Math.max(0, ENGINE_ORDER.indexOf(selectedTrack.engine));
  const variationIdx = VARIATION_KEYS.indexOf(variation);
  const loopIdx = Math.max(0, LOOP_LENGTHS.indexOf(stepLoop.length));

  const stopRoll = () => {
    if (rollTimerRef.current !== null) {
      window.clearInterval(rollTimerRef.current);
      rollTimerRef.current = null;
    }
  };

  const startRoll = () => {
    stopRoll();
    onTriggerTrack(selectedTrack.id);
    const sixteenthMs = (60 / Math.max(40, bpm) / 4) * 1000;
    const ms = Math.max(28, Math.round(sixteenthMs / activeFillSpeed.multiplier));
    rollTimerRef.current = window.setInterval(() => {
      onTriggerTrack(selectedTrack.id);
    }, ms);
  };

  const knobConfig = useMemo<
    { binding: KnobBinding; value: number; min: number; max: number; def: number; onChange: (v: number) => void }[]
  >(() => {
    if (isPerfFilling) {
      return [
        {
          binding: { label: 'SPEED', valueText: `${activeFillSpeed.label} ${activeFillSpeed.noteValue}` },
          value: fillSpeedIdx,
          min: 0,
          max: FILL_SPEEDS.length - 1,
          def: 1,
          onChange: (i) => onChangeFillSpeedIdx(i),
        },
        {
          binding: { label: 'TUNE', valueText: `${Math.round(selectedTrack.tune)}` },
          value: selectedTrack.tune,
          min: 0,
          max: 100,
          def: 50,
          onChange: (v) => onUpdateTrack(selectedTrack.id, { tune: v }),
        },
        {
          binding: { label: 'DECAY', valueText: `${Math.round(selectedTrack.decay)}` },
          value: selectedTrack.decay,
          min: 0,
          max: 100,
          def: 50,
          onChange: (v) => onUpdateTrack(selectedTrack.id, { decay: v }),
        },
        {
          binding: { label: 'VEL', valueText: `${Math.round(fillVelocity)}%` },
          value: fillVelocity,
          min: 40,
          max: 120,
          def: 92,
          onChange: (v) => onChangeFillVelocity(v),
        },
      ];
    }

    switch (page) {
      case 'EDIT':
        return [
          {
            binding: { label: 'STEP', valueText: String(inspectedStepIdx + 1).padStart(2, '0') },
            value: inspectedStepIdx,
            min: 0,
            max: 15,
            def: 0,
            onChange: (v) => setInspectedStepIdx(v),
          },
          {
            binding: { label: 'REPT', valueText: `×${inspectedStep.subSteps}` },
            value: inspectedStep.subSteps,
            min: 1,
            max: 4,
            def: 1,
            onChange: (v) =>
              onUpdateStep(
                selectedTrack.id,
                inspectedStepIdx,
                { subSteps: v as 1 | 2 | 3 | 4, active: true },
                isFillLayer
              ),
          },
          {
            binding: { label: 'PROB', valueText: `${inspectedStep.probability}%` },
            value: inspectedStep.probability,
            min: 10,
            max: 100,
            def: 100,
            onChange: (v) =>
              onUpdateStep(
                selectedTrack.id,
                inspectedStepIdx,
                { probability: v },
                isFillLayer
              ),
          },
          {
            binding: { label: 'VEL', valueText: `${Math.round(inspectedStep.velocity * 100)}%` },
            value: Math.round(inspectedStep.velocity * 100),
            min: 20,
            max: 100,
            def: 85,
            onChange: (v) =>
              onUpdateStep(
                selectedTrack.id,
                inspectedStepIdx,
                { velocity: v / 100 },
                isFillLayer
              ),
          },
        ];
      case 'ARP':
        return [
          {
            binding: { label: 'LOOP', valueText: `${stepLoop.length}` },
            value: loopIdx,
            min: 0,
            max: LOOP_LENGTHS.length - 1,
            def: 0,
            onChange: (i) => {
              const len = LOOP_LENGTHS[i];
              onChangeStepLoop({ start: Math.min(stepLoop.start, 16 - len), length: len });
            },
          },
          {
            binding: { label: 'START', valueText: String(stepLoop.start + 1).padStart(2, '0') },
            value: stepLoop.start,
            min: 0,
            max: Math.max(0, 16 - stepLoop.length),
            def: 0,
            onChange: (s) => onChangeStepLoop({ ...stepLoop, start: s }),
          },
          {
            binding: { label: 'FILL', valueText: `${activeFillSpeed.label}` },
            value: fillSpeedIdx,
            min: 0,
            max: FILL_SPEEDS.length - 1,
            def: 1,
            onChange: (i) => onChangeFillSpeedIdx(i),
          },
          {
            binding: { label: 'VEL', valueText: `${Math.round(fillVelocity)}%` },
            value: fillVelocity,
            min: 40,
            max: 120,
            def: 92,
            onChange: (v) => onChangeFillVelocity(v),
          },
        ];
      case 'FX':
        return [
          { binding: { label: 'DRIVE', valueText: `${Math.round(fx.drive)}%` }, value: fx.drive, min: 0, max: 100, def: 20, onChange: (v) => onUpdateFx({ drive: v }) },
          { binding: { label: 'REVERB', valueText: `${Math.round(fx.reverbMix)}%` }, value: fx.reverbMix, min: 0, max: 100, def: 24, onChange: (v) => onUpdateFx({ reverbMix: v }) },
          { binding: { label: 'DELAY', valueText: `${Math.round(fx.delayMix)}%` }, value: fx.delayMix, min: 0, max: 100, def: 20, onChange: (v) => onUpdateFx({ delayMix: v }) },
          { binding: { label: 'FILTER', valueText: `${fx.filterCutoff > 0 ? '+' : ''}${Math.round(fx.filterCutoff)}` }, value: fx.filterCutoff + 50, min: 0, max: 100, def: 50, onChange: (v) => onUpdateFx({ filterCutoff: v - 50 }) },
        ];
      case 'ENV':
        return [
          { binding: { label: 'PITCH', valueText: `${Math.round(selectedTrack.pitchEnvAmt)}%` }, value: selectedTrack.pitchEnvAmt, min: 0, max: 100, def: 50, onChange: (v) => onUpdateTrack(selectedTrack.id, { pitchEnvAmt: v }) },
          { binding: { label: 'DECAY', valueText: `${Math.round(selectedTrack.decay)}%` }, value: selectedTrack.decay, min: 0, max: 100, def: 45, onChange: (v) => onUpdateTrack(selectedTrack.id, { decay: v }, true) },
          { binding: { label: 'RATIO', valueText: `${Math.round(selectedTrack.opRatio)}%` }, value: selectedTrack.opRatio, min: 0, max: 100, def: 50, onChange: (v) => onUpdateTrack(selectedTrack.id, { opRatio: v }) },
          { binding: { label: 'FDBK', valueText: `${Math.round(selectedTrack.opFeedback)}%` }, value: selectedTrack.opFeedback, min: 0, max: 100, def: 25, onChange: (v) => onUpdateTrack(selectedTrack.id, { opFeedback: v }) },
        ];
      case 'LFO': {
        const tgtIdx = Math.max(0, LFO_TARGETS.indexOf(selectedTrack.lfoTarget));
        return [
          { binding: { label: 'RATE', valueText: `${Math.round(selectedTrack.lfoRate)}%` }, value: selectedTrack.lfoRate, min: 0, max: 100, def: 30, onChange: (v) => onUpdateTrack(selectedTrack.id, { lfoRate: v }) },
          { binding: { label: 'DEPTH', valueText: `${Math.round(selectedTrack.lfoDepth)}%` }, value: selectedTrack.lfoDepth, min: 0, max: 100, def: 0, onChange: (v) => onUpdateTrack(selectedTrack.id, { lfoDepth: v }) },
          { binding: { label: 'TARGET', valueText: selectedTrack.lfoTarget.toUpperCase() }, value: tgtIdx, min: 0, max: 2, def: 1, onChange: (i) => onUpdateTrack(selectedTrack.id, { lfoTarget: LFO_TARGETS[i] }) },
          { binding: { label: 'DLY TM', valueText: `${Math.round(fx.delayTime)}%` }, value: fx.delayTime, min: 0, max: 100, def: 38, onChange: (v) => onUpdateFx({ delayTime: v }) },
        ];
      }
      case 'SEL':
        return [
          { binding: { label: 'LEVEL', valueText: `${Math.round(selectedTrack.level)}` }, value: selectedTrack.level, min: 0, max: 100, def: 80, onChange: (v) => onUpdateTrack(selectedTrack.id, { level: v }) },
          { binding: { label: 'PAN', valueText: `${selectedTrack.pan > 0 ? 'R' : selectedTrack.pan < 0 ? 'L' : 'C'}${Math.abs(Math.round(selectedTrack.pan))}` }, value: selectedTrack.pan + 50, min: 0, max: 100, def: 50, onChange: (v) => onUpdateTrack(selectedTrack.id, { pan: v - 50 }) },
          { binding: { label: 'REV SND', valueText: `${Math.round(selectedTrack.reverbSend)}%` }, value: selectedTrack.reverbSend, min: 0, max: 100, def: 20, onChange: (v) => onUpdateTrack(selectedTrack.id, { reverbSend: v }) },
          { binding: { label: 'DLY SND', valueText: `${Math.round(selectedTrack.delaySend)}%` }, value: selectedTrack.delaySend, min: 0, max: 100, def: 15, onChange: (v) => onUpdateTrack(selectedTrack.id, { delaySend: v }) },
        ];
      case 'SEQ':
        return [
          { binding: { label: 'BPM', valueText: `${bpm}` }, value: bpm, min: 60, max: 200, def: 124, onChange: onChangeBpm },
          { binding: { label: 'SWING', valueText: `${swing}%` }, value: swing, min: 50, max: 75, def: 50, onChange: onChangeSwing },
          { binding: { label: 'LEN', valueText: `${selectedTrack.lastStep}` }, value: selectedTrack.lastStep, min: 1, max: 16, def: 16, onChange: (v) => onUpdateTrack(selectedTrack.id, { lastStep: v }) },
          { binding: { label: 'LAYER', valueText: editLayer.toUpperCase() }, value: isFillLayer ? 1 : 0, min: 0, max: 1, def: 0, onChange: (v) => setEditLayer(v >= 1 ? 'fill' : 'main') },
        ];
      case 'GLO':
        return [
          { binding: { label: 'BPM', valueText: `${bpm}` }, value: bpm, min: 60, max: 200, def: 124, onChange: onChangeBpm },
          { binding: { label: 'SWING', valueText: `${swing}%` }, value: swing, min: 50, max: 75, def: 50, onChange: onChangeSwing },
          { binding: { label: 'MIDI CH', valueText: `${firmwareConfig.midiChannel}` }, value: firmwareConfig.midiChannel, min: 1, max: 16, def: 10, onChange: (v) => onUpdateFirmwareConfig({ midiChannel: v }) },
          { binding: { label: 'DLY FB', valueText: `${Math.round(fx.delayFeedback)}%` }, value: fx.delayFeedback, min: 0, max: 95, def: 35, onChange: (v) => onUpdateFx({ delayFeedback: v }) },
        ];
      case 'HOME':
      default:
        return [
          { binding: { label: 'TUNE', valueText: `${Math.round(selectedTrack.tune)}` }, value: selectedTrack.tune, min: 0, max: 100, def: 50, onChange: (v) => onUpdateTrack(selectedTrack.id, { tune: v }, true) },
          { binding: { label: 'DECAY', valueText: `${Math.round(selectedTrack.decay)}` }, value: selectedTrack.decay, min: 0, max: 100, def: 50, onChange: (v) => onUpdateTrack(selectedTrack.id, { decay: v }, true) },
          { binding: { label: 'COLOR', valueText: `${Math.round(selectedTrack.color)}` }, value: selectedTrack.color, min: 0, max: 100, def: 50, onChange: (v) => onUpdateTrack(selectedTrack.id, { color: v }, true) },
          { binding: { label: 'DRIVE', valueText: `${Math.round(selectedTrack.drive)}` }, value: selectedTrack.drive, min: 0, max: 100, def: 30, onChange: (v) => onUpdateTrack(selectedTrack.id, { drive: v }, true) },
        ];
    }
  }, [
    page,
    isPerfFilling,
    perfMode,
    activeFillSpeed,
    fillSpeedIdx,
    fillVelocity,
    inspectedStepIdx,
    inspectedStep,
    isFillLayer,
    editLayer,
    stepLoop,
    loopIdx,
    fx,
    selectedTrack,
    bpm,
    swing,
    firmwareConfig.midiChannel,
    onChangeFillSpeedIdx,
    onChangeFillVelocity,
    onUpdateStep,
    onChangeStepLoop,
    onUpdateFx,
    onUpdateTrack,
    onChangeBpm,
    onChangeSwing,
    onUpdateFirmwareConfig,
  ]);

  const knobBindings: [KnobBinding, KnobBinding, KnobBinding, KnobBinding] = [
    knobConfig[0].binding,
    knobConfig[1].binding,
    knobConfig[2].binding,
    knobConfig[3].binding,
  ];

  const handleBlackKeyDown = (bk: BlackKeySpec) => {
    if (bk.role === 'track' && bk.trackId) {
      if (perfMode) onStartPerfFill(bk.trackId);
      else onSelectTrack(bk.trackId, true);
    } else if (bk.role === 'fill') {
      onSetFill(true);
    } else if (bk.role === 'mute') {
      onUpdateTrack(selectedTrack.id, { muted: !selectedTrack.muted });
    } else if (bk.role === 'var') {
      onCycleVariation();
    } else if (bk.role === 'hit') {
      if (page === 'ARP') {
        startRoll();
      } else if (page === 'EDIT') {
        onUpdateStep(
          selectedTrack.id,
          inspectedStepIdx,
          { accent: !inspectedStep.accent },
          isFillLayer
        );
      } else if (page === 'SEL') {
        onUpdateTrack(selectedTrack.id, { solo: !selectedTrack.solo });
      } else if (page === 'GLO') {
        onRandomizeTrack(selectedTrack.id);
      } else {
        onTriggerTrack(selectedTrack.id);
      }
    } else if (bk.role === 'clear') {
      if (page === 'GLO') onClearAccentSteps();
      else onClearSelectedTrack(isFillLayer);
    }
  };

  const blackKeyLabel = (bk: BlackKeySpec) => {
    if (bk.role !== 'hit') return bk.label;
    if (page === 'ARP') return 'ROLL';
    if (page === 'EDIT') return 'ACC';
    if (page === 'SEL') return 'SOLO';
    if (page === 'GLO') return 'GEN';
    return 'HIT';
  };

  const renderModeButton = (btn: { id: Fm1Page | 'SAVE' | 'PLAY' | 'REC'; label: string }) => {
    const isActive =
      btn.id === 'PLAY'
        ? isPlaying
        : btn.id === 'REC'
        ? motionRec
        : btn.id === page;

    const ledColor =
      btn.id === 'PLAY' && isPlaying
        ? '#22C55E'
        : btn.id === 'REC' && motionRec
        ? '#EF4444'
        : btn.id === 'ARP' && perfMode
        ? '#FACC15'
        : isActive
        ? '#F97316'
        : '#14171D';

    return (
      <button
        key={btn.id}
        type="button"
        onClick={() => {
          if (btn.id === 'PLAY') onTogglePlay();
          else if (btn.id === 'REC') onToggleMotionRec();
          else if (btn.id === 'SAVE') onSaveLocal();
          else if (btn.id === 'EDIT' && page === 'EDIT') {
            setEditLayer((l) => (l === 'main' ? 'fill' : 'main'));
          } else if (btn.id === 'ARP' && page === 'ARP') {
            onTogglePerfMode();
          } else {
            onChangePage(btn.id);
          }
        }}
        className={`relative h-[54px] rounded-md border flex flex-col items-center justify-center gap-1.5 transition-all active:translate-y-[1px] cursor-pointer ${
          isActive
            ? 'bg-[#252A34] border-[#4A5365] text-white'
            : 'bg-[#1B1F27] border-[#2C3340] text-[#B8C0CE] hover:bg-[#232833] hover:text-white'
        }`}
      >
        <span
          className="w-5 h-[3px] rounded-full transition-colors"
          style={{ backgroundColor: ledColor }}
        />
        <span className="font-mono text-[11px] font-semibold tracking-wider leading-none whitespace-nowrap">
          {btn.id === 'PLAY' ? (isPlaying ? 'STOP' : 'PLAY') : btn.label}
        </span>
      </button>
    );
  };

  return (
    <section className="space-y-3">
      {/* Pure M-VAVE FM-1 Hardware Enclosure (nothing outside the physical unit!) */}
      <div className="relative rounded-2xl bg-[#191C22] border-2 border-[#2C323E] shadow-[0_28px_70px_rgba(0,0,0,0.55)] overflow-hidden">
        {/* Top rear edge port markings */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-2 bg-[#13161B] border-b border-[#252A34] text-[10px] font-mono text-[#7C8596]">
          <div className="flex items-center gap-3">
            <span className="text-[#CBD2DF] font-semibold tracking-widest">M-VAVE</span>
            <span className="text-[#F97316] font-semibold tracking-widest">FM-1</span>
          </div>
          <div className="flex items-center gap-4">
            <span>OUT 3.5mm</span>
            <span>MIDI IN</span>
            <span>USB-C</span>
          </div>
        </div>

        <div className="p-5 md:p-6 lg:p-7">
          <div className="grid grid-cols-1 lg:grid-cols-[auto_230px_minmax(264px,308px)_1fr] gap-6 lg:gap-7 items-center">
            {/* Far-Left Integrated Speaker Grille */}
            <div className="hidden lg:grid grid-cols-2 gap-1.5 py-2 pr-1" aria-hidden="true">
              {Array.from({ length: 24 }, (_, i) => (
                <span key={i} className="w-1.5 h-1.5 rounded-full bg-[#0C0E11] shadow-inner" />
              ))}
            </div>

            {/* LEFT PANEL: MASTER · SELECT · PRESETS · ALGORITHM + OCT- / OCT+ */}
            <div className="flex flex-col gap-4 bg-[#14171D] border border-[#242933] rounded-xl p-4">
              <div className="grid grid-cols-2 gap-x-3 gap-y-4 justify-items-center">
                <RotaryKnob
                  label="MASTER"
                  value={fx.masterVolume}
                  defaultValue={82}
                  unit="%"
                  size="md"
                  accentColor="#ECEEF2"
                  onChange={(v) => onUpdateFx({ masterVolume: v })}
                />
                <RotaryKnob
                  label="SELECT"
                  value={selectIdx}
                  min={0}
                  max={5}
                  defaultValue={0}
                  size="md"
                  sublabel={selectedTrack.shortLabel}
                  accentColor="#F97316"
                  onChange={(idx) => onSelectTrack(TRACK_IDS[idx], true)}
                />
                <RotaryKnob
                  label="PRESETS"
                  value={presetIdx}
                  min={0}
                  max={KIT_PRESETS.length - 1}
                  defaultValue={0}
                  size="md"
                  sublabel={`K${presetIdx + 1}`}
                  accentColor="#FACC15"
                  onChange={(idx) => {
                    const p = KIT_PRESETS[idx];
                    if (p) onLoadPreset(p.id);
                  }}
                />
                <RotaryKnob
                  label="ALGORITHM"
                  value={engineIdx}
                  min={0}
                  max={ENGINE_ORDER.length - 1}
                  defaultValue={0}
                  size="md"
                  sublabel={ENGINE_SHORT[selectedTrack.engine]}
                  accentColor="#38BDF8"
                  onChange={(idx) => {
                    const eng = ENGINE_ORDER[idx];
                    if (eng) onUpdateTrack(selectedTrack.id, { engine: eng });
                  }}
                />
              </div>

              <div className="pt-2 border-t border-[#222731] space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono text-[#7C8596]">
                  <span>VAR</span>
                  <span className="text-[#ECEEF2]">{variation} / H</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const prev = (variationIdx - 1 + VARIATION_KEYS.length) % VARIATION_KEYS.length;
                      onChangeVariation(VARIATION_KEYS[prev]);
                    }}
                    className="h-9 rounded-md border border-[#2E3543] bg-[#1E232B] font-mono text-[11px] font-semibold text-[#CBD2DF] hover:bg-[#272D38] hover:text-white active:translate-y-[1px] cursor-pointer"
                  >
                    OCT–
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (variationIdx + 1) % VARIATION_KEYS.length;
                      onChangeVariation(VARIATION_KEYS[next]);
                    }}
                    className="h-9 rounded-md border border-[#2E3543] bg-[#1E232B] font-mono text-[11px] font-semibold text-[#CBD2DF] hover:bg-[#272D38] hover:text-white active:translate-y-[1px] cursor-pointer"
                  >
                    OCT+
                  </button>
                </div>
              </div>
            </div>

            {/* CENTER PANEL: Recessed 1.54" 240×240 TFT Display */}
            <div className="flex flex-col items-center">
              <div className="w-full max-w-[308px] rounded-xl bg-[#090B0E] p-2 border border-[#2E3542] shadow-[inset_0_2px_10px_rgba(0,0,0,0.8)]">
                <Fm1Display
                  page={page}
                  selectedTrack={selectedTrack}
                  tracks={tracks}
                  steps={displayedSteps}
                  accentSteps={accentSteps}
                  editLayer={editLayer}
                  inspectedStepIdx={inspectedStepIdx}
                  stepLoop={stepLoop}
                  rollRate={`${activeFillSpeed.label} ${activeFillSpeed.noteValue}`}
                  perfMode={perfMode}
                  heldFillTracks={heldFillTracks}
                  fillSpeed={activeFillSpeed}
                  fillVelocity={fillVelocity}
                  fx={fx}
                  currentStep={currentStep}
                  isPlaying={isPlaying}
                  motionRec={motionRec}
                  fillActive={fillActive}
                  bpm={bpm}
                  swing={swing}
                  variation={variation}
                  midiChannel={firmwareConfig.midiChannel}
                  knobBindings={knobBindings}
                  theme={firmwareConfig.oledTheme}
                  saveNotice={saveNotice}
                />
              </div>
            </div>

            {/* RIGHT PANEL: KNOB 1–4 + Exact 2×6 Mode Matrix */}
            <div className="flex flex-col gap-5 bg-[#14171D] border border-[#242933] rounded-xl p-4 md:p-5">
              <div className="grid grid-cols-4 gap-2 sm:gap-4 justify-items-center pb-4 border-b border-[#222731]">
                {knobConfig.map((k, idx) => (
                  <RotaryKnob
                    key={`knob-${idx}`}
                    label={`KNOB ${idx + 1}`}
                    value={k.value}
                    min={k.min}
                    max={k.max}
                    defaultValue={k.def}
                    sublabel={`${k.binding.label} ${k.binding.valueText}`}
                    accentColor={
                      idx === 0
                        ? '#F97316'
                        : idx === 1
                        ? '#F59E0B'
                        : idx === 2
                        ? '#FACC15'
                        : '#EF4444'
                    }
                    onChange={k.onChange}
                  />
                ))}
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {FM1_ROW_1.map(renderModeButton)}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {FM1_ROW_2.map(renderModeButton)}
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM ZONE: Authentic F3–G5 27-Key Piano Keyboard (16 white + 11 black) */}
          <div className="mt-7 pt-5 border-t border-[#262C37]">
            <div className="overflow-x-auto pb-1">
              <div className="relative min-w-[780px] h-[168px] select-none bg-[#0E1014] p-2 rounded-lg border border-[#252A34]">
                <div className="grid grid-cols-16 gap-[3px] h-full">
                  {WHITE_KEYS.map((wk) => {
                    const isAccentMode = page === 'GLO';
                    const st = activeTrackSteps[wk.stepIdx];
                    const isOn = isAccentMode ? accentSteps[wk.stepIdx] : st.active;
                    const isHead =
                      isPlaying && wk.stepIdx === currentStep % selectedTrack.lastStep;
                    const isCursor = page === 'EDIT' && wk.stepIdx === inspectedStepIdx;
                    const outOfRange = !isAccentMode && wk.stepIdx >= selectedTrack.lastStep;
                    const beatMarker = wk.stepIdx % 4 === 0;

                    return (
                      <button
                        key={wk.note}
                        type="button"
                        onClick={() => {
                          if (isAccentMode) {
                            onToggleAccentStep(wk.stepIdx);
                          } else {
                            setInspectedStepIdx(wk.stepIdx);
                            onToggleStep(selectedTrack.id, wk.stepIdx, isFillLayer);
                          }
                        }}
                        className={`relative h-full rounded-b-md rounded-t-[2px] border flex flex-col items-center justify-end pb-2.5 gap-1.5 transition-all active:translate-y-[1px] cursor-pointer ${
                          outOfRange
                            ? 'bg-[#2A2F3A] border-[#1F232C] opacity-40'
                            : isOn
                            ? isAccentMode
                              ? 'bg-[#F3EED9] border-[#D6CB9E]'
                              : 'bg-[#E9ECF2] border-[#C5CCD8]'
                            : 'bg-[#DCE1EA] border-[#B8C0CC] hover:bg-[#F1F3F7]'
                        } ${isCursor ? 'ring-2 ring-[#FACC15] ring-inset' : ''}`}
                        title={
                          isAccentMode
                            ? `${wk.note} — Global Accent ${wk.stepIdx + 1}`
                            : `${wk.note} — Step ${wk.stepIdx + 1} (${selectedTrack.shortLabel} · ${editLayer})`
                        }
                      >
                        <span
                          className="w-6 h-2 rounded-[2px] transition-colors"
                          style={{
                            backgroundColor: isHead
                              ? '#22C55E'
                              : isOn
                              ? isAccentMode
                                ? '#EAB308'
                                : beatMarker
                                ? '#EF4444'
                                : '#F97316'
                              : '#262B35',
                          }}
                        />
                        <span className="font-mono text-[10px] font-bold text-[#14171D] leading-none">
                          {String(wk.stepIdx + 1).padStart(2, '0')}
                        </span>
                        <span className="font-mono text-[9px] text-[#5B6474] leading-none">
                          {!isAccentMode && st.active && st.subSteps > 1
                            ? `×${st.subSteps}`
                            : wk.note}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* 11 Overlapping Black Keys */}
                <div className="pointer-events-none absolute inset-2">
                  {BLACK_KEYS.map((bk) => {
                    const leftPct = ((bk.afterWhiteIdx + 1) / 16) * 100;
                    const isSelectedTrack =
                      bk.role === 'track' && bk.trackId === selectedTrack.id;
                    const isHeldFill =
                      bk.role === 'track' &&
                      bk.trackId !== undefined &&
                      perfMode &&
                      heldFillTracks.includes(bk.trackId);
                    const isActiveState =
                      isHeldFill ||
                      (bk.role === 'fill' && fillActive) ||
                      (bk.role === 'mute' && selectedTrack.muted) ||
                      (bk.role === 'hit' && page === 'SEL' && selectedTrack.solo);

                    return (
                      <button
                        key={bk.id}
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          handleBlackKeyDown(bk);
                        }}
                        onPointerUp={() => {
                          if (bk.role === 'track' && bk.trackId) onStopPerfFill(bk.trackId);
                          if (bk.role === 'fill') onSetFill(false);
                          if (bk.role === 'hit') stopRoll();
                        }}
                        onPointerCancel={() => {
                          if (bk.role === 'track' && bk.trackId) onStopPerfFill(bk.trackId);
                          if (bk.role === 'fill' && fillActive) onSetFill(false);
                          stopRoll();
                        }}
                        onPointerLeave={() => {
                          if (bk.role === 'track' && bk.trackId && heldFillTracks.includes(bk.trackId)) {
                            onStopPerfFill(bk.trackId);
                          }
                          if (bk.role === 'fill' && fillActive) onSetFill(false);
                          stopRoll();
                        }}
                        style={{
                          left: `${leftPct}%`,
                          width: '4.15%',
                        }}
                        className={`pointer-events-auto absolute top-0 -translate-x-1/2 h-[57%] rounded-b-md border flex flex-col items-center justify-end pb-2 gap-1.5 shadow-[0_6px_12px_rgba(0,0,0,0.65)] transition-transform active:translate-y-[1px] cursor-pointer ${
                          isHeldFill
                            ? 'bg-[#3A2E14] border-[#FACC15] text-[#FACC15] translate-y-[1px]'
                            : isSelectedTrack
                            ? 'bg-[#26201C] border-[#F97316] text-white'
                            : isActiveState
                            ? 'bg-[#2B2618] border-[#FACC15] text-[#FACC15]'
                            : 'bg-[#171A20] border-[#343B49] text-[#D2D8E3] hover:bg-[#222731]'
                        }`}
                        title={
                          bk.role === 'track' && perfMode
                            ? `${bk.note} — Houd vast voor ${bk.label} step fill`
                            : `${bk.note} — ${blackKeyLabel(bk)}`
                        }
                      >
                        <span
                          className="w-3.5 h-1 rounded-full"
                          style={{
                            backgroundColor: isHeldFill
                              ? '#FACC15'
                              : bk.role === 'track' && perfMode
                              ? '#CA8A04'
                              : isSelectedTrack
                              ? '#F97316'
                              : bk.role === 'fill' && fillActive
                              ? '#FACC15'
                              : bk.role === 'mute' && selectedTrack.muted
                              ? '#EF4444'
                              : bk.role === 'hit' && page === 'SEL' && selectedTrack.solo
                              ? '#FACC15'
                              : '#2C3340',
                          }}
                        />
                        <span className="font-mono text-[9px] font-bold tracking-tight leading-none">
                          {blackKeyLabel(bk)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Single quiet line for keyboard shortcuts only */}
      <p className="text-center text-xs text-[#7C8596] font-mono">
        Spatie = Play/Stop · 1–6 = BD–OH{perfMode ? ' (houd = fill)' : ''} · P = Perf mode ({perfMode ? 'AAN' : 'UIT'}) · F = Fill-in
      </p>
    </section>
  );
};
