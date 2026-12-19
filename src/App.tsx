import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import {
  clonePreset,
  createEmptyStep,
  KIT_PRESETS,
  normalizeEngine,
} from './audio/presets';
import { sharedAudioEngine } from './audio/tr6sEngine';
import { FirmwareStudioView } from './components/FirmwareStudioView';
import { Fm1HardwareView } from './components/Fm1HardwareView';
import { MidiFlashView } from './components/MidiFlashView';
import {
  DEFAULT_FIRMWARE_CONFIG,
  generateFirmwareFiles,
} from './firmware/generateFirmware';
import { buildZipBlob, triggerDownload } from './firmware/zipBuilder';
import {
  AppView,
  FILL_SPEEDS,
  FirmwareConfig,
  Fm1Page,
  KitPreset,
  MasterFxParams,
  MidiLogEntry,
  StepData,
  TRACK_IDS,
  TrackId,
  TrackParams,
  VARIATION_KEYS,
  VariationKey,
} from './types/synth';
import { sharedMidiManager, WebMidiStatus } from './utils/webMidi';

const STORAGE_PRESET_KEY = 'fm1_tr6s_active_preset_v2';
const STORAGE_CONFIG_KEY = 'fm1_tr6s_fw_config_v1';

function loadInitialPreset(): KitPreset {
  try {
    const raw = localStorage.getItem(STORAGE_PRESET_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as KitPreset;
      if (parsed?.tracks?.length === 6 && parsed?.variations?.A) {
        return {
          ...parsed,
          tracks: parsed.tracks.map((t) => ({
            ...t,
            engine: normalizeEngine(t.engine),
          })),
        };
      }
    }
  } catch {
    // fallback to default
  }
  return clonePreset(KIT_PRESETS[0]);
}

function loadInitialConfig(): FirmwareConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (raw) {
      return { ...DEFAULT_FIRMWARE_CONFIG, ...(JSON.parse(raw) as Partial<FirmwareConfig>) };
    }
  } catch {
    // fallback
  }
  return DEFAULT_FIRMWARE_CONFIG;
}

export function App() {
  const [view, setView] = useState<AppView>('simulator');
  const [fm1Page, setFm1Page] = useState<Fm1Page>('HOME');
  const [preset, setPreset] = useState<KitPreset>(loadInitialPreset);
  const [firmwareConfig, setFirmwareConfig] = useState<FirmwareConfig>(loadInitialConfig);
  const [selectedTrackId, setSelectedTrackId] = useState<TrackId>('BD');
  const [activeVariation, setActiveVariation] = useState<VariationKey>('A');
  const [isPlaying, setIsPlaying] = useState(false);
  const [motionRec, setMotionRec] = useState(false);
  const [fillActive, setFillActive] = useState(false);
  const [perfMode, setPerfMode] = useState(false);
  const [heldFillTracks, setHeldFillTracks] = useState<TrackId[]>([]);
  const [fillSpeedIdx, setFillSpeedIdx] = useState(1); // default ×1 (1/16)
  const [fillVelocity, setFillVelocity] = useState(92); // 40..120%
  const [currentStep, setCurrentStep] = useState(0);
  const [stepLoop, setStepLoop] = useState({ start: 0, length: 16 });
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Web MIDI state
  const [midiStatus, setMidiStatus] = useState<WebMidiStatus>(() =>
    sharedMidiManager.getStatus()
  );
  const [selectedInputId, setSelectedInputId] = useState<string | null>(null);
  const [selectedOutputId, setSelectedOutputId] = useState<string | null>(null);
  const [midiLog, setMidiLog] = useState<MidiLogEntry[]>([]);
  const midiLogCounter = useRef(1);

  // Refs for accurate audio lookahead scheduler
  const presetRef = useRef(preset);
  const variationRef = useRef(activeVariation);
  const fillRef = useRef(fillActive);
  const perfModeRef = useRef(perfMode);
  const heldFillTracksRef = useRef<Set<TrackId>>(new Set());
  const fillSpeedIdxRef = useRef(fillSpeedIdx);
  const fillVelocityRef = useRef(fillVelocity);
  const fillTimersRef = useRef<Partial<Record<TrackId, number>>>({});
  const loopRef = useRef(stepLoop);
  const isPlayingRef = useRef(isPlaying);
  const schedulerTimerRef = useRef<number | null>(null);
  const nextNoteTimeRef = useRef(0);
  const seqStepRef = useRef(0);
  const trackStepsRef = useRef<Record<TrackId, number>>({
    BD: 0, SD: 0, LT: 0, HC: 0, CH: 0, OH: 0,
  });

  useEffect(() => {
    presetRef.current = preset;
    sharedAudioEngine.updateMasterFx(preset.fx, preset.bpm);
  }, [preset]);

  useEffect(() => {
    variationRef.current = activeVariation;
  }, [activeVariation]);

  useEffect(() => {
    fillRef.current = fillActive;
  }, [fillActive]);

  useEffect(() => {
    perfModeRef.current = perfMode;
    if (!perfMode) {
      // Stop any held fills when leaving Performance Mode
      Object.values(fillTimersRef.current).forEach((timerId) => {
        if (timerId !== undefined) window.clearTimeout(timerId);
      });
      fillTimersRef.current = {};
      heldFillTracksRef.current.clear();
      setHeldFillTracks([]);
    }
  }, [perfMode]);

  useEffect(() => {
    fillSpeedIdxRef.current = fillSpeedIdx;
  }, [fillSpeedIdx]);

  useEffect(() => {
    fillVelocityRef.current = fillVelocity;
  }, [fillVelocity]);

  useEffect(() => {
    loopRef.current = stepLoop;
  }, [stepLoop]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PRESET_KEY, JSON.stringify(preset));
    } catch {
      // ignore
    }
  }, [preset]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(firmwareConfig));
    } catch {
      // ignore
    }
  }, [firmwareConfig]);

  const appendMidiLog = useCallback((direction: 'IN' | 'OUT', type: string, detail: string) => {
    const now = new Date();
    const time = `${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}.${String(Math.floor(now.getMilliseconds() / 100))}`;
    setMidiLog((prev) => [
      { id: midiLogCounter.current++, time, direction, type, detail },
      ...prev.slice(0, 39),
    ]);
  }, []);

  useEffect(() => {
    sharedMidiManager.setCallbacks({
      onStateChange: (status) => setMidiStatus(status),
      onNoteOn: (ch, note, vel) => {
        appendMidiLog('IN', `Note ${note}`, `Ch ${ch} · Vel ${vel}`);
        const match = presetRef.current.tracks.find((t) => t.midiNote === note);
        if (match) {
          sharedAudioEngine.triggerTrack(match, undefined, vel / 127, vel > 110);
          setSelectedTrackId(match.id);
        }
      },
      onCc: (ch, cc, val) => {
        appendMidiLog('IN', `CC ${cc}`, `Ch ${ch} · Val ${val}`);
        if (cc === 74) {
          setPreset((p) => ({
            ...p,
            fx: { ...p.fx, filterCutoff: Math.round((val / 127) * 100) - 50 },
          }));
        }
      },
    });
  }, [appendMidiLog]);

  const scheduleStep = useCallback((stepIdx: number, time: number) => {
    const curPreset = presetRef.current;
    const variation = curPreset.variations[variationRef.current];
    const hasSolo = curPreset.tracks.some((t) => t.solo);
    const globalAccent = variation.accentSteps[stepIdx];
    const sixteenthSec = 60 / Math.max(40, curPreset.bpm) / 4;

    curPreset.tracks.forEach((track) => {
      const ts = trackStepsRef.current[track.id] % Math.max(1, track.lastStep);
      const stepData = fillRef.current
        ? variation.fillSteps[track.id][ts]
        : variation.steps[track.id][ts];

      const audible = hasSolo ? track.solo : !track.muted;
      const overriddenByPerfFill =
        perfModeRef.current && heldFillTracksRef.current.has(track.id);

      if (audible && stepData.active && !overriddenByPerfFill) {
        const passProb =
          stepData.probability >= 100 || Math.random() * 100 < stepData.probability;
        if (passProb) {
          const subs = stepData.subSteps || 1;
          for (let r = 0; r < subs; r++) {
            const subTime = time + (sixteenthSec / subs) * r;
            const subVel = r === 0 ? stepData.velocity : stepData.velocity * 0.78;
            sharedAudioEngine.triggerTrack(
              track,
              subTime,
              subVel,
              globalAccent || stepData.accent,
              stepData.motion
            );
          }
        }
      }
      trackStepsRef.current[track.id] = (ts + 1) % Math.max(1, track.lastStep);
    });

    const delayMs = Math.max(0, (time - sharedAudioEngine.getCurrentTime()) * 1000);
    window.setTimeout(() => {
      if (isPlayingRef.current) {
        setCurrentStep(stepIdx);
      }
    }, delayMs);
  }, []);

  const runScheduler = useCallback(() => {
    const curPreset = presetRef.current;
    const lookahead = 0.11;
    while (nextNoteTimeRef.current < sharedAudioEngine.getCurrentTime() + lookahead) {
      const step = seqStepRef.current;
      scheduleStep(step, nextNoteTimeRef.current);

      const base16th = 60 / Math.max(40, curPreset.bpm) / 4;
      const swingAmt = (curPreset.swing - 50) / 100;
      const stepDur = step % 2 === 0 ? base16th * (1 + swingAmt) : base16th * (1 - swingAmt);
      nextNoteTimeRef.current += stepDur;

      const loop = loopRef.current;
      const rel = (step - loop.start + 16) % 16;
      const nextRel = (rel + 1) % Math.max(1, loop.length);
      seqStepRef.current = (loop.start + nextRel) % 16;
    }
  }, [scheduleStep]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      if (schedulerTimerRef.current !== null) {
        window.clearInterval(schedulerTimerRef.current);
        schedulerTimerRef.current = null;
      }
      setIsPlaying(false);
    } else {
      const ctx = sharedAudioEngine.ensureContext();
      sharedAudioEngine.updateMasterFx(presetRef.current.fx, presetRef.current.bpm);
      seqStepRef.current = loopRef.current.start;
      trackStepsRef.current = {
        BD: loopRef.current.start,
        SD: loopRef.current.start,
        LT: loopRef.current.start,
        HC: loopRef.current.start,
        CH: loopRef.current.start,
        OH: loopRef.current.start,
      };
      setCurrentStep(loopRef.current.start);
      nextNoteTimeRef.current = ctx.currentTime + 0.04;
      setIsPlaying(true);
      schedulerTimerRef.current = window.setInterval(runScheduler, 24);
    }
  }, [isPlaying, runScheduler]);

  useEffect(() => {
    return () => {
      if (schedulerTimerRef.current !== null) {
        window.clearInterval(schedulerTimerRef.current);
      }
      Object.values(fillTimersRef.current).forEach((timerId) => {
        if (timerId !== undefined) window.clearTimeout(timerId);
      });
    };
  }, []);

  const triggerTrack = useCallback((id: TrackId, velOverride?: number, accent = false) => {
    const track = presetRef.current.tracks.find((t) => t.id === id);
    if (track) {
      sharedAudioEngine.ensureContext();
      sharedAudioEngine.updateMasterFx(presetRef.current.fx, presetRef.current.bpm);
      sharedAudioEngine.triggerTrack(track, undefined, velOverride ?? 0.92, accent);
    }
  }, []);

  const stopPerfFill = useCallback((id: TrackId) => {
    const existing = fillTimersRef.current[id];
    if (existing !== undefined) {
      window.clearTimeout(existing);
      delete fillTimersRef.current[id];
    }
    if (heldFillTracksRef.current.delete(id)) {
      setHeldFillTracks(Array.from(heldFillTracksRef.current));
    }
  }, []);

  const stopAllPerfFills = useCallback(() => {
    Object.values(fillTimersRef.current).forEach((timerId) => {
      if (timerId !== undefined) window.clearTimeout(timerId);
    });
    fillTimersRef.current = {};
    if (heldFillTracksRef.current.size > 0) {
      heldFillTracksRef.current.clear();
      setHeldFillTracks([]);
    }
  }, []);

  const startPerfFill = useCallback(
    (id: TrackId) => {
      if (heldFillTracksRef.current.has(id)) return;
      setSelectedTrackId(id);
      heldFillTracksRef.current.add(id);
      setHeldFillTracks(Array.from(heldFillTracksRef.current));

      let hitCount = 0;
      const fireAndSchedule = () => {
        if (!perfModeRef.current || !heldFillTracksRef.current.has(id)) {
          delete fillTimersRef.current[id];
          return;
        }
        const velBase = Math.max(0.25, Math.min(1.2, fillVelocityRef.current / 100));
        const isAccent = hitCount % 4 === 0 && fillVelocityRef.current >= 95;
        triggerTrack(id, isAccent ? velBase : velBase * 0.92, isAccent);
        hitCount += 1;

        const speed = FILL_SPEEDS[fillSpeedIdxRef.current] ?? FILL_SPEEDS[1];
        const sixteenthMs = (60 / Math.max(40, presetRef.current.bpm) / 4) * 1000;
        const intervalMs = Math.max(24, Math.round(sixteenthMs / speed.multiplier));
        fillTimersRef.current[id] = window.setTimeout(fireAndSchedule, intervalMs);
      };

      fireAndSchedule();
    },
    [triggerTrack]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'f' || e.key === 'F') {
        setFillActive(true);
      } else if ((e.key === 'p' || e.key === 'P') && !e.repeat) {
        setPerfMode((m) => !m);
      } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const tid = TRACK_IDS[idx];
        if (!tid) return;
        if (perfModeRef.current) {
          if (!e.repeat) startPerfFill(tid);
        } else {
          setSelectedTrackId(tid);
          triggerTrack(tid);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        setFillActive(false);
      } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const tid = TRACK_IDS[idx];
        if (tid) stopPerfFill(tid);
      }
    };
    const onBlur = () => {
      setFillActive(false);
      stopAllPerfFills();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [togglePlay, triggerTrack, startPerfFill, stopPerfFill, stopAllPerfFills]);

  const handleSelectTrack = useCallback(
    (id: TrackId, audition = false) => {
      setSelectedTrackId(id);
      if (audition) triggerTrack(id);
    },
    [triggerTrack]
  );

  const handleUpdateTrack = useCallback(
    (id: TrackId, patch: Partial<TrackParams>, recordMotion = false) => {
      setPreset((prev) => {
        const nextTracks = prev.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t));
        let nextVariations = prev.variations;

        if (recordMotion && isPlayingRef.current && motionRec) {
          const curVar = prev.variations[variationRef.current];
          const sIdx = seqStepRef.current;
          const curStep = curVar.steps[id][sIdx];
          const motionPatch: StepData['motion'] = { ...(curStep.motion ?? {}) };
          if (patch.tune !== undefined) motionPatch.tune = patch.tune;
          if (patch.decay !== undefined) motionPatch.decay = patch.decay;
          if (patch.color !== undefined) motionPatch.color = patch.color;
          if (patch.drive !== undefined) motionPatch.drive = patch.drive;

          const nextTrackSteps = curVar.steps[id].map((s, i) =>
            i === sIdx ? { ...s, motion: motionPatch } : s
          );
          nextVariations = {
            ...prev.variations,
            [variationRef.current]: {
              ...curVar,
              steps: { ...curVar.steps, [id]: nextTrackSteps },
            },
          };
        }

        return { ...prev, tracks: nextTracks, variations: nextVariations };
      });
    },
    [motionRec]
  );

  const handleUpdateFx = useCallback((patch: Partial<MasterFxParams>) => {
    setPreset((prev) => ({ ...prev, fx: { ...prev.fx, ...patch } }));
  }, []);

  const handleToggleStep = useCallback(
    (trackId: TrackId, stepIdx: number, isFill = false) => {
      setPreset((prev) => {
        const v = prev.variations[variationRef.current];
        const target = isFill ? v.fillSteps : v.steps;
        const nextRow = target[trackId].map((s, i) =>
          i === stepIdx ? { ...s, active: !s.active } : s
        );
        return {
          ...prev,
          variations: {
            ...prev.variations,
            [variationRef.current]: {
              ...v,
              [isFill ? 'fillSteps' : 'steps']: { ...target, [trackId]: nextRow },
            },
          },
        };
      });
    },
    []
  );

  const handleUpdateStep = useCallback(
    (trackId: TrackId, stepIdx: number, patch: Partial<StepData>, isFill = false) => {
      setPreset((prev) => {
        const v = prev.variations[variationRef.current];
        const target = isFill ? v.fillSteps : v.steps;
        const nextRow = target[trackId].map((s, i) =>
          i === stepIdx ? { ...s, ...patch } : s
        );
        return {
          ...prev,
          variations: {
            ...prev.variations,
            [variationRef.current]: {
              ...v,
              [isFill ? 'fillSteps' : 'steps']: { ...target, [trackId]: nextRow },
            },
          },
        };
      });
    },
    []
  );

  const handleToggleAccentStep = useCallback((stepIdx: number) => {
    setPreset((prev) => {
      const v = prev.variations[variationRef.current];
      const nextAccent = v.accentSteps.map((a, i) => (i === stepIdx ? !a : a));
      return {
        ...prev,
        variations: {
          ...prev.variations,
          [variationRef.current]: { ...v, accentSteps: nextAccent },
        },
      };
    });
  }, []);

  const handleClearAccentSteps = useCallback(() => {
    setPreset((prev) => {
      const v = prev.variations[variationRef.current];
      return {
        ...prev,
        variations: {
          ...prev.variations,
          [variationRef.current]: { ...v, accentSteps: Array.from({ length: 16 }, () => false) },
        },
      };
    });
  }, []);

  const handleClearTrack = useCallback((trackId: TrackId, isFill = false) => {
    setPreset((prev) => {
      const v = prev.variations[variationRef.current];
      const target = isFill ? v.fillSteps : v.steps;
      return {
        ...prev,
        variations: {
          ...prev.variations,
          [variationRef.current]: {
            ...v,
            [isFill ? 'fillSteps' : 'steps']: {
              ...target,
              [trackId]: Array.from({ length: 16 }, () => createEmptyStep()),
            },
          },
        },
      };
    });
  }, []);

  const handleRandomizeTrack = useCallback((trackId: TrackId) => {
    const density =
      trackId === 'BD' ? 0.32 : trackId === 'CH' ? 0.65 : trackId === 'SD' ? 0.22 : 0.28;
    setPreset((prev) => {
      const v = prev.variations[variationRef.current];
      const nextRow = Array.from({ length: 16 }, (_, i) => {
        const forceKick = trackId === 'BD' && i === 0;
        const active = forceKick || Math.random() < density;
        return {
          active,
          velocity: 0.65 + Math.random() * 0.35,
          subSteps: (active && Math.random() < 0.14 ? 2 : 1) as 1 | 2 | 3 | 4,
          probability: active && Math.random() < 0.2 ? 70 : 100,
          accent: i % 4 === 0 && active && Math.random() < 0.4,
        };
      });
      return {
        ...prev,
        variations: {
          ...prev.variations,
          [variationRef.current]: {
            ...v,
            steps: { ...v.steps, [trackId]: nextRow },
          },
        },
      };
    });
  }, []);

  const handleLoadPreset = (presetId: string) => {
    const found = KIT_PRESETS.find((k) => k.id === presetId);
    if (found) {
      setPreset(clonePreset(found));
      setActiveVariation('A');
      setSaveNotice(`KIT: ${found.name}`);
      setTimeout(() => setSaveNotice(null), 1100);
    }
  };

  const handleSaveLocal = () => {
    try {
      localStorage.setItem(STORAGE_PRESET_KEY, JSON.stringify(preset));
      setSaveNotice('SAVED');
      setTimeout(() => setSaveNotice(null), 1100);
    } catch {
      // ignore
    }
  };

  const handleDownloadFirmwareZip = useCallback(() => {
    const files = generateFirmwareFiles(firmwareConfig, preset);
    const blob = buildZipBlob(files);
    triggerDownload(
      blob,
      `fm1-tr6s-firmware-v${firmwareConfig.firmwareVersion.replace(/\s+/g, '_')}.zip`
    );
  }, [firmwareConfig, preset]);

  const handleConnectMidi = async () => {
    const status = await sharedMidiManager.connect();
    setMidiStatus(status);
  };

  const handleTestSendNote = (note: number, label: string) => {
    sharedMidiManager.sendNoteOn(firmwareConfig.midiChannel, note, 110);
    appendMidiLog('OUT', `Note ${note} (${label})`, `Ch ${firmwareConfig.midiChannel} · Vel 110`);
    const tr = preset.tracks.find((t) => t.midiNote === note);
    if (tr) triggerTrack(tr.id);
  };

  const activeVarData = useMemo(
    () => preset.variations[activeVariation],
    [preset.variations, activeVariation]
  );

  const navItems: { id: AppView; label: string }[] = [
    { id: 'simulator', label: 'Hardware' },
    { id: 'firmware', label: 'Firmware' },
    { id: 'midi', label: 'MIDI & Flash' },
  ];

  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#ECEEF2] flex flex-col">
      {/* Strict 3-zone Top Bar — only real hardware, firmware export, and MIDI/flash */}
      <header className="sticky top-0 z-30 bg-[#0D0F12]/95 backdrop-blur border-b border-[#20242D]">
        <div className="max-w-[1380px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setView('simulator')}
            className="font-display text-lg font-bold tracking-tight text-[#ECEEF2] whitespace-nowrap shrink-0 cursor-pointer"
          >
            FM-1 TR-6S
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === item.id
                    ? 'border-[#F97316] text-white'
                    : 'border-transparent text-[#8B94A3] hover:text-[#ECEEF2]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={handleDownloadFirmwareZip}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F97316] text-[#0D0F12] text-xs font-semibold hover:bg-[#FB923C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Firmware
          </button>
        </div>

        <nav className="md:hidden flex items-center gap-4 px-4 pb-2.5 overflow-x-auto text-xs font-medium">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`pb-1 border-b-2 whitespace-nowrap shrink-0 ${
                view === item.id
                  ? 'border-[#F97316] text-white'
                  : 'border-transparent text-[#8B94A3]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content — Pure FM-1 Hardware centered without any PC-only transport or sequencer UI */}
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 md:px-6 py-8 md:py-10 flex flex-col justify-center">
        {view === 'simulator' && (
          <Fm1HardwareView
            page={fm1Page}
            onChangePage={setFm1Page}
            presetId={preset.id}
            onLoadPreset={handleLoadPreset}
            tracks={preset.tracks}
            selectedTrackId={selectedTrackId}
            onSelectTrack={handleSelectTrack}
            onUpdateTrack={handleUpdateTrack}
            steps={activeVarData.steps}
            fillSteps={activeVarData.fillSteps}
            accentSteps={activeVarData.accentSteps}
            onToggleStep={handleToggleStep}
            onUpdateStep={handleUpdateStep}
            onToggleAccentStep={handleToggleAccentStep}
            onClearAccentSteps={handleClearAccentSteps}
            onRandomizeTrack={handleRandomizeTrack}
            stepLoop={stepLoop}
            onChangeStepLoop={setStepLoop}
            fx={preset.fx}
            onUpdateFx={handleUpdateFx}
            bpm={preset.bpm}
            onChangeBpm={(bpm) => setPreset((p) => ({ ...p, bpm }))}
            swing={preset.swing}
            onChangeSwing={(swing) => setPreset((p) => ({ ...p, swing }))}
            currentStep={currentStep}
            isPlaying={isPlaying}
            onTogglePlay={togglePlay}
            motionRec={motionRec}
            onToggleMotionRec={() => setMotionRec((r) => !r)}
            fillActive={fillActive}
            onSetFill={setFillActive}
            perfMode={perfMode}
            onTogglePerfMode={() => setPerfMode((m) => !m)}
            heldFillTracks={heldFillTracks}
            onStartPerfFill={startPerfFill}
            onStopPerfFill={stopPerfFill}
            fillSpeedIdx={fillSpeedIdx}
            onChangeFillSpeedIdx={setFillSpeedIdx}
            fillVelocity={fillVelocity}
            onChangeFillVelocity={setFillVelocity}
            variation={activeVariation}
            onChangeVariation={setActiveVariation}
            onCycleVariation={() =>
              setActiveVariation((v) => {
                const idx = VARIATION_KEYS.indexOf(v);
                return VARIATION_KEYS[(idx + 1) % VARIATION_KEYS.length];
              })
            }
            onSaveLocal={handleSaveLocal}
            onTriggerTrack={triggerTrack}
            onClearSelectedTrack={(isFill) => handleClearTrack(selectedTrackId, isFill)}
            firmwareConfig={firmwareConfig}
            onUpdateFirmwareConfig={(patch) => setFirmwareConfig((c) => ({ ...c, ...patch }))}
            saveNotice={saveNotice}
          />
        )}

        {view === 'firmware' && (
          <FirmwareStudioView
            config={firmwareConfig}
            onUpdateConfig={(patch) => setFirmwareConfig((c) => ({ ...c, ...patch }))}
            activePreset={preset}
            onDownloadZip={handleDownloadFirmwareZip}
          />
        )}

        {view === 'midi' && (
          <MidiFlashView
            midiStatus={midiStatus}
            onConnectMidi={handleConnectMidi}
            onSelectInput={(id) => {
              setSelectedInputId(id);
              sharedMidiManager.selectInput(id);
            }}
            onSelectOutput={(id) => {
              setSelectedOutputId(id);
              sharedMidiManager.selectOutput(id);
            }}
            selectedInputId={selectedInputId}
            selectedOutputId={selectedOutputId}
            midiChannel={firmwareConfig.midiChannel}
            midiLog={midiLog}
            onClearLog={() => setMidiLog([])}
            tracks={preset.tracks}
            onTestSendNote={handleTestSendNote}
          />
        )}
      </main>
    </div>
  );
}

export default App;
