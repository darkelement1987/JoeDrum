import React, { useEffect, useRef } from 'react';
import { sharedAudioEngine } from '../audio/tr6sEngine';
import {
  FillSpeedOption,
  FirmwareConfig,
  Fm1Page,
  MasterFxParams,
  StepData,
  TRACK_IDS,
  TrackId,
  TrackParams,
  VariationKey,
} from '../types/synth';

export interface KnobBinding {
  label: string;
  valueText: string;
}

interface Fm1DisplayProps {
  page: Fm1Page;
  selectedTrack: TrackParams;
  tracks: TrackParams[];
  steps: Record<TrackId, StepData[]>;
  accentSteps: boolean[];
  editLayer: 'main' | 'fill';
  inspectedStepIdx: number;
  stepLoop: { start: number; length: number };
  rollRate: string;
  perfMode: boolean;
  heldFillTracks: TrackId[];
  fillSpeed: FillSpeedOption;
  fillVelocity: number;
  fx: MasterFxParams;
  currentStep: number;
  isPlaying: boolean;
  motionRec: boolean;
  fillActive: boolean;
  bpm: number;
  swing: number;
  variation: VariationKey;
  midiChannel: number;
  knobBindings: [KnobBinding, KnobBinding, KnobBinding, KnobBinding];
  theme: FirmwareConfig['oledTheme'];
  saveNotice?: string | null;
}

export const Fm1Display: React.FC<Fm1DisplayProps> = ({
  page,
  selectedTrack,
  tracks,
  steps,
  accentSteps,
  editLayer,
  inspectedStepIdx,
  stepLoop,
  rollRate,
  perfMode,
  heldFillTracks,
  fillSpeed,
  fillVelocity,
  fx,
  currentStep,
  isPlaying,
  motionRec,
  fillActive,
  bpm,
  swing,
  variation,
  midiChannel,
  knobBindings,
  theme,
  saveNotice,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const palette =
    theme === 'phosphor-fm1'
      ? { primary: '#FACC15', bg: '#151714', grid: '#2B2F28', muted: '#9A9F8F' }
      : theme === 'mono-green'
      ? { primary: '#4ADE80', bg: '#0A130D', grid: '#1E3024', muted: '#7FA389' }
      : { primary: '#F97316', bg: '#111317', grid: '#232830', muted: '#8E96A4' };

  useEffect(() => {
    let rafId = 0;
    const buffer = new Uint8Array(256);

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          ctx.strokeStyle = palette.grid;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.moveTo(w / 2, 0);
          ctx.lineTo(w / 2, h);
          ctx.stroke();

          sharedAudioEngine.getWaveform(buffer);
          ctx.strokeStyle = theme === 'amber-dark' ? '#FACC15' : palette.primary;
          ctx.lineWidth = 2;
          ctx.beginPath();
          const slice = w / buffer.length;
          for (let i = 0; i < buffer.length; i++) {
            const v = (buffer[i] - 128) / 128;
            const x = i * slice;
            const y = h / 2 + v * (h * 0.44);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [palette.grid, palette.primary, theme]);

  const activeSteps = steps[selectedTrack.id];
  const inspected = activeSteps[inspectedStepIdx];
  const hasMotion = Boolean(inspected?.motion && Object.keys(inspected.motion).length > 0);

  return (
    <div
      className="relative w-full max-w-[304px] aspect-square rounded-lg border-2 border-[#2B313C] p-3 flex flex-col justify-between shadow-inner overflow-hidden"
      style={{ backgroundColor: palette.bg }}
    >
      {/* Top TFT status line (fits cleanly in 240px width) */}
      <div
        className="flex items-center justify-between text-[11px] font-mono border-b pb-1.5"
        style={{ borderColor: palette.grid }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-semibold" style={{ color: palette.primary }}>
            {page}
          </span>
          <span className="text-[#ECEEF2]">{selectedTrack.shortLabel}</span>
          <span style={{ color: editLayer === 'fill' ? '#FACC15' : palette.muted }}>
            {editLayer === 'fill' ? 'FL' : variation}
          </span>
        </div>
        <div className="flex items-center gap-1.5 tabular-nums">
          {motionRec && <span className="text-[#EF4444] font-semibold">REC</span>}
          {perfMode && <span className="text-[#FACC15] font-semibold">PERF</span>}
          {fillActive && <span className="text-[#F97316] font-semibold">FILL</span>}
          <span className="text-[#ECEEF2]">{bpm}</span>
        </div>
      </div>

      {/* Main 240×240 TFT Viewport */}
      <div className="flex-1 flex flex-col justify-between py-2 min-h-0">
        {saveNotice ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-1">
            <span className="font-mono text-sm font-semibold" style={{ color: palette.primary }}>
              {saveNotice}
            </span>
            <span className="text-[11px]" style={{ color: palette.muted }}>
              Opgeslagen in flash
            </span>
          </div>
        ) : perfMode && heldFillTracks.length > 0 ? (
          <div className="flex-1 flex flex-col justify-between py-1">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-[#FACC15] font-semibold">PERF FILL</span>
              <span className="text-[#ECEEF2]">{heldFillTracks.join(' + ')}</span>
            </div>
            <div
              className="rounded border p-3 flex flex-col items-center justify-center gap-1"
              style={{ borderColor: '#FACC15', backgroundColor: '#1A170D' }}
            >
              <div className="font-mono text-2xl font-bold text-[#FACC15] tabular-nums leading-none">
                {fillSpeed.label}
              </div>
              <div className="font-mono text-xs text-[#ECEEF2] tabular-nums">
                {fillSpeed.noteValue} · {bpm} BPM
              </div>
              <div className="font-mono text-[10px]" style={{ color: palette.muted }}>
                Vel {Math.round(fillVelocity)}% · draai K1 voor timing
              </div>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {TRACK_IDS.map((tid) => {
                const active = heldFillTracks.includes(tid);
                return (
                  <div
                    key={tid}
                    className="h-5 rounded-[2px] flex items-center justify-center font-mono text-[9px] font-bold"
                    style={{
                      backgroundColor: active ? '#FACC15' : palette.grid,
                      color: active ? '#0D0F12' : palette.muted,
                    }}
                  >
                    {tid}
                  </div>
                );
              })}
            </div>
          </div>
        ) : page === 'HOME' ? (
          <>
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-[#ECEEF2] font-medium truncate">
                {selectedTrack.name}
                {selectedTrack.muted ? ' [M]' : selectedTrack.solo ? ' [S]' : ''}
              </span>
              <span style={{ color: palette.muted }}>
                {selectedTrack.engine === 'tr-606'
                  ? 'TR-606'
                  : selectedTrack.engine === 'tr-808'
                  ? 'TR-808'
                  : selectedTrack.engine === 'tr-909'
                  ? 'TR-909'
                  : 'FM-6S'}
              </span>
            </div>
            <div
              className="my-1.5 rounded border overflow-hidden"
              style={{ borderColor: palette.grid, backgroundColor: '#0A0C0F' }}
            >
              <canvas ref={canvasRef} width={276} height={80} className="w-full h-[80px] block" />
            </div>
            <div className="grid grid-cols-16 gap-[2px] pt-1">
              {activeSteps.map((st, idx) => {
                const isPlay = isPlaying && idx === currentStep % selectedTrack.lastStep;
                const isDisabled = idx >= selectedTrack.lastStep;
                return (
                  <div
                    key={idx}
                    className="h-5 rounded-[2px] flex items-end justify-center pb-[2px]"
                    style={{
                      backgroundColor: isDisabled
                        ? '#191C22'
                        : isPlay
                        ? '#FFFFFF'
                        : st.active
                        ? idx % 4 === 0
                          ? '#EF4444'
                          : palette.primary
                        : palette.grid,
                      opacity: isDisabled ? 0.35 : 1,
                    }}
                  >
                    {st.active && st.subSteps > 1 && (
                      <span className="text-[7px] font-mono font-bold text-[#0D0F12] leading-none">
                        {st.subSteps}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : page === 'EDIT' ? (
          <div className="flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-[#ECEEF2]">
                STEP {String(inspectedStepIdx + 1).padStart(2, '0')} ·{' '}
                {inspected.active ? 'AAN' : 'UIT'}
              </span>
              <span style={{ color: editLayer === 'fill' ? '#FACC15' : palette.muted }}>
                LAAG: {editLayer.toUpperCase()}
              </span>
            </div>

            {/* Compact 16-step cursor strip */}
            <div className="grid grid-cols-16 gap-[2px] py-1">
              {activeSteps.map((st, idx) => {
                const isCursor = idx === inspectedStepIdx;
                const isPlay = isPlaying && idx === currentStep % selectedTrack.lastStep;
                return (
                  <div
                    key={idx}
                    className="h-7 rounded-[2px] flex items-center justify-center"
                    style={{
                      backgroundColor: isPlay
                        ? '#FFFFFF'
                        : st.active
                        ? palette.primary
                        : palette.grid,
                      outline: isCursor ? '2px solid #FACC15' : 'none',
                      outlineOffset: '-1px',
                    }}
                  >
                    {st.active && st.subSteps > 1 && (
                      <span className="text-[8px] font-mono font-bold text-[#0D0F12]">
                        {st.subSteps}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Inspected step numeric details */}
            <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px]">
              <div className="rounded px-1.5 py-1.5 border" style={{ borderColor: palette.grid }}>
                <div style={{ color: palette.muted }}>REPT</div>
                <div className="text-[#ECEEF2] text-xs font-semibold">×{inspected.subSteps}</div>
              </div>
              <div className="rounded px-1.5 py-1.5 border" style={{ borderColor: palette.grid }}>
                <div style={{ color: palette.muted }}>PROB</div>
                <div className="text-[#ECEEF2] text-xs font-semibold">{inspected.probability}%</div>
              </div>
              <div className="rounded px-1.5 py-1.5 border" style={{ borderColor: palette.grid }}>
                <div style={{ color: palette.muted }}>VEL</div>
                <div className="text-[#ECEEF2] text-xs font-semibold">
                  {Math.round(inspected.velocity * 100)}%
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono" style={{ color: palette.muted }}>
              <span>
                ACC:{inspected.accent ? 'AAN' : 'UIT'} · M:{hasMotion ? 'JA' : 'NEE'}
              </span>
              <span>D#5=ACC · EDIT=LAAG</span>
            </div>
          </div>
        ) : page === 'ARP' ? (
          <div className="flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-[#ECEEF2]">Loop & Performance</span>
              <span style={{ color: perfMode ? '#FACC15' : palette.muted }}>
                PERF: {perfMode ? 'AAN' : 'UIT'}
              </span>
            </div>

            <div className="grid grid-cols-16 gap-[2px] py-1.5">
              {Array.from({ length: 16 }, (_, idx) => {
                const inLoop = idx >= stepLoop.start && idx < stepLoop.start + stepLoop.length;
                const isPlay = isPlaying && idx === currentStep;
                return (
                  <div
                    key={idx}
                    className="h-7 rounded-[2px] flex items-center justify-center text-[8px] font-mono"
                    style={{
                      backgroundColor: isPlay
                        ? '#FFFFFF'
                        : inLoop
                        ? palette.primary
                        : palette.grid,
                      color: isPlay || inLoop ? '#0D0F12' : palette.muted,
                      opacity: inLoop ? 1 : 0.45,
                    }}
                  >
                    {idx + 1}
                  </div>
                );
              })}
            </div>

            <div className="space-y-0.5 text-[10px] font-mono" style={{ color: palette.muted }}>
              <div className="flex justify-between">
                <span>Fill: {rollRate}</span>
                <span>Vel: {Math.round(fillVelocity)}%</span>
              </div>
              <div className="flex justify-between">
                <span>{perfMode ? 'Houd BD–OH = fill' : 'Druk ARP = PERF'}</span>
                <span>D#5 = Roll</span>
              </div>
            </div>
          </div>
        ) : page === 'FX' ? (
          <div className="flex-1 flex flex-col justify-between py-1">
            <div className="text-[11px] font-mono" style={{ color: palette.muted }}>
              Master Effect Chain
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-[11px] font-mono">
              {[
                { name: 'DRIVE', val: fx.drive, max: 100 },
                { name: 'REVERB', val: fx.reverbMix, max: 100 },
                { name: 'DELAY', val: fx.delayMix, max: 100 },
                {
                  name: 'FILTER',
                  val: fx.filterCutoff + 50,
                  max: 100,
                  raw: `${fx.filterCutoff > 0 ? '+' : ''}${fx.filterCutoff}`,
                },
              ].map((item) => (
                <div key={item.name} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#CBD2DF]">{item.name}</span>
                    <span style={{ color: palette.primary }}>
                      {item.raw ?? `${Math.round(item.val)}%`}
                    </span>
                  </div>
                  <div className="h-2 rounded-sm overflow-hidden" style={{ backgroundColor: palette.grid }}>
                    <div
                      className="h-full"
                      style={{
                        width: `${Math.max(0, Math.min(100, (item.val / item.max) * 100))}%`,
                        backgroundColor: palette.primary,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="text-[10px] font-mono" style={{ color: palette.muted }}>
              Soft-clip + comb reverb + delay
            </div>
          </div>
        ) : page === 'ENV' || page === 'LFO' ? (
          <div className="flex-1 flex flex-col justify-between">
            <div className="flex justify-between text-[11px] font-mono">
              <span className="text-[#ECEEF2]">
                {page === 'ENV' ? 'FM Operator Envelope' : 'Track LFO Modulator'}
              </span>
              <span style={{ color: palette.primary }}>{selectedTrack.shortLabel}</span>
            </div>
            <svg
              viewBox="0 0 260 88"
              className="w-full h-[88px] rounded border"
              style={{ borderColor: palette.grid, backgroundColor: '#0A0C0F' }}
            >
              {page === 'ENV' ? (
                <>
                  <path
                    d={`M 10 76 L 18 ${76 - selectedTrack.drive * 0.54} Q ${40 + selectedTrack.decay * 1.4} ${76 - selectedTrack.pitchEnvAmt * 0.34}, ${60 + selectedTrack.decay * 1.9} 76`}
                    fill="none"
                    stroke={palette.primary}
                    strokeWidth="2.5"
                  />
                  <path
                    d={`M 10 76 L 14 ${76 - selectedTrack.color * 0.58} L ${30 + selectedTrack.opFeedback * 1.4} 76`}
                    fill="none"
                    stroke="#FACC15"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                </>
              ) : (
                <path
                  d={Array.from({ length: 52 }, (_, i) => {
                    const x = 6 + i * 4.8;
                    const freq = 0.14 + (selectedTrack.lfoRate / 100) * 0.65;
                    const amp = 4 + (selectedTrack.lfoDepth / 100) * 30;
                    const y = 44 + Math.sin(i * freq) * amp;
                    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                  }).join(' ')}
                  fill="none"
                  stroke={palette.primary}
                  strokeWidth="2.2"
                />
              )}
            </svg>
            <div className="flex justify-between text-[10px] font-mono" style={{ color: palette.muted }}>
              <span>
                {page === 'ENV'
                  ? `Pitch ${selectedTrack.pitchEnvAmt}%`
                  : `Doel: ${selectedTrack.lfoTarget.toUpperCase()}`}
              </span>
              <span>
                {page === 'ENV'
                  ? `Ratio ${selectedTrack.opRatio}%`
                  : `Diepte ${selectedTrack.lfoDepth}%`}
              </span>
            </div>
          </div>
        ) : page === 'SEQ' ? (
          <div className="flex-1 flex flex-col justify-between">
            <div className="flex justify-between text-[11px] font-mono">
              <span className="text-[#ECEEF2]">6×16 Matrix ({editLayer.toUpperCase()})</span>
              <span style={{ color: palette.muted }}>SW {swing}%</span>
            </div>
            <div className="space-y-1.5 my-1">
              {TRACK_IDS.map((tid) => {
                const tr = tracks.find((t) => t.id === tid)!;
                const trSteps = steps[tid];
                const isSel = tid === selectedTrack.id;
                return (
                  <div key={tid} className="flex items-center gap-1.5">
                    <span
                      className="w-5 text-[9px] font-mono font-semibold"
                      style={{ color: isSel ? palette.primary : palette.muted }}
                    >
                      {tid}
                    </span>
                    <div className="flex-1 grid grid-cols-16 gap-[1.5px]">
                      {trSteps.map((s, idx) => {
                        const playCol = isPlaying && idx === currentStep % tr.lastStep;
                        return (
                          <div
                            key={idx}
                            className="h-3 rounded-[1px]"
                            style={{
                              backgroundColor:
                                idx >= tr.lastStep
                                  ? '#181B20'
                                  : playCol
                                  ? '#FFFFFF'
                                  : s.active
                                  ? tr.muted
                                    ? '#4B5563'
                                    : tr.colorHex
                                  : palette.grid,
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[10px] font-mono" style={{ color: palette.muted }}>
              <span>Len {selectedTrack.shortLabel}: {selectedTrack.lastStep}/16</span>
              <span>K4=MAIN/FILL</span>
            </div>
          </div>
        ) : page === 'SEL' ? (
          <div className="flex-1 flex flex-col justify-between py-1">
            <div className="flex justify-between text-[11px] font-mono" style={{ color: palette.muted }}>
              <span>Track Mixer</span>
              <span>D#5 = SOLO</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {tracks.map((tr) => {
                const sel = tr.id === selectedTrack.id;
                return (
                  <div
                    key={tr.id}
                    className="rounded px-2 py-2 border text-center font-mono"
                    style={{
                      borderColor: sel ? palette.primary : palette.grid,
                      backgroundColor: sel ? '#1F1B16' : '#16191F',
                    }}
                  >
                    <div
                      className="text-xs font-semibold"
                      style={{ color: tr.muted ? '#6B7280' : tr.colorHex }}
                    >
                      {tr.shortLabel}
                    </div>
                    <div className="text-[10px] text-[#9BA3B1]">
                      {tr.solo ? 'SOLO' : tr.muted ? 'MUTE' : `L:${tr.level}`}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="text-[10px] font-mono" style={{ color: palette.muted }}>
              Pan: {selectedTrack.pan > 0 ? `R${selectedTrack.pan}` : selectedTrack.pan < 0 ? `L${Math.abs(selectedTrack.pan)}` : 'C'} · R:{selectedTrack.reverbSend} D:{selectedTrack.delaySend}
            </div>
          </div>
        ) : (
          /* GLO page: Global Accent editor on white keys + MIDI/Swing/BPM */
          <div className="flex-1 flex flex-col justify-between">
            <div className="flex justify-between text-[11px] font-mono">
              <span className="text-[#ECEEF2]">Global Accent & MIDI</span>
              <span style={{ color: palette.primary }}>CH {midiChannel}</span>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-mono" style={{ color: palette.muted }}>
                Witte toetsen = Accent steps 01–16
              </div>
              <div className="grid grid-cols-16 gap-[2px]">
                {accentSteps.map((on, idx) => {
                  const isPlay = isPlaying && idx === currentStep;
                  return (
                    <div
                      key={idx}
                      className="h-6 rounded-[2px]"
                      style={{
                        backgroundColor: isPlay ? '#FFFFFF' : on ? '#FACC15' : palette.grid,
                      }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="flex justify-between text-[10px] font-mono" style={{ color: palette.muted }}>
              <span>D#5 = GEN {selectedTrack.shortLabel}</span>
              <span>F#5 = WIS ACC</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom dynamic KNOB 1–4 strip (exact FM-1 TFT layout) */}
      <div className="grid grid-cols-4 gap-1 border-t pt-1.5" style={{ borderColor: palette.grid }}>
        {knobBindings.map((k, idx) => (
          <div key={idx} className="text-center min-w-0">
            <div className="text-[9px] font-mono truncate" style={{ color: palette.muted }}>
              {k.label}
            </div>
            <div className="text-[11px] font-mono font-semibold truncate text-[#ECEEF2]">
              {k.valueText}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
