import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode, FolderArchive } from 'lucide-react';
import { generateFirmwareFiles } from '../firmware/generateFirmware';
import { triggerDownload } from '../firmware/zipBuilder';
import { FirmwareConfig, KitPreset } from '../types/synth';

interface FirmwareStudioViewProps {
  config: FirmwareConfig;
  onUpdateConfig: (patch: Partial<FirmwareConfig>) => void;
  activePreset: KitPreset;
  onDownloadZip: () => void;
}

export const FirmwareStudioView: React.FC<FirmwareStudioViewProps> = ({
  config,
  onUpdateConfig,
  activePreset,
  onDownloadZip,
}) => {
  const files = useMemo(
    () => generateFirmwareFiles(config, activePreset),
    [config, activePreset]
  );
  const [selectedPath, setSelectedPath] = useState(files[0].path);
  const [copied, setCopied] = useState(false);

  const selectedFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([selectedFile.content], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, selectedFile.path);
  };

  return (
    <section className="space-y-6">
      {/* Honest hardware note & primary download header */}
      <div className="rounded-xl bg-[#16191F] border border-[#2A303B] p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <h2 className="font-display text-xl font-semibold text-[#ECEEF2]">
            M-VAVE FM-1 C-Firmware (m-vave/fm1_open SDK)
          </h2>
          <p className="text-sm text-[#A2AAB8] leading-relaxed">
            Deze broncode is afgestemd op de echte <span className="font-mono text-[#ECEEF2]">JieLi AC7911B (pi32v2)</span> chip
            en de CS4344 audio-DAC van de FM-1. Jouw actieve browser-kit (<span className="text-[#ECEEF2]">{activePreset.name}</span>)
            en patronen staan live ingebakken in <span className="font-mono text-[#ECEEF2]">tr6s_presets.h</span>.
            Voor het compileren naar een flashbaar <span className="font-mono text-[#ECEEF2]">.fwsc</span>-pakket heb je lokaal Windows x64,
            de officiële <span className="font-mono text-[#ECEEF2]">m-vave/fm1_open</span> SDK (<span className="font-mono text-[#ECEEF2]">sdk/Build.ps1</span>)
            en JieLi toolchain 2.5.3 (<span className="font-mono text-[#ECEEF2]">C:\JL\pi32</span>) nodig.
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadZip}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#F97316] text-[#0D0F12] font-semibold text-sm hover:bg-[#FB923C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderArchive className="w-4 h-4" />
          Download Firmware ZIP ({files.length} bestanden)
        </button>
      </div>

      {/* Config + Code split workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-6 items-start">
        {/* Left: Firmware Config Customizer */}
        <div className="rounded-xl bg-[#16191F] border border-[#2A303B] p-5 space-y-5">
          <div>
            <h3 className="font-display text-base font-semibold text-[#ECEEF2]">
              Firmware-instellingen
            </h3>
            <p className="text-xs text-[#8B94A3] mt-0.5">
              Past <span className="font-mono">tr6s_config.h</span> en <span className="font-mono">tr6s_ui.c</span> direct aan.
            </p>
          </div>

          <div className="space-y-4 text-xs">
            <label className="block space-y-1">
              <span className="text-[#CBD2DF]">Apparaatnaam</span>
              <input
                type="text"
                value={config.deviceName}
                onChange={(e) => onUpdateConfig({ deviceName: e.target.value })}
                maxLength={20}
                className="w-full h-9 px-3 rounded bg-[#111419] border border-[#2B313C] font-mono text-[#ECEEF2] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F97316]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[#CBD2DF]">Samplerate</span>
                <select
                  value={config.sampleRate}
                  onChange={(e) => onUpdateConfig({ sampleRate: Number(e.target.value) as 44100 | 48000 })}
                  className="w-full h-9 px-2 rounded bg-[#111419] border border-[#2B313C] font-mono text-[#ECEEF2]"
                >
                  <option value={44100}>44.1 kHz</option>
                  <option value={48000}>48.0 kHz</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[#CBD2DF]">DMA Buffer</span>
                <select
                  value={config.blockSize}
                  onChange={(e) => onUpdateConfig({ blockSize: Number(e.target.value) as 64 | 128 | 256 })}
                  className="w-full h-9 px-2 rounded bg-[#111419] border border-[#2B313C] font-mono text-[#ECEEF2]"
                >
                  <option value={64}>64 smp</option>
                  <option value={128}>128 smp</option>
                  <option value={256}>256 smp</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[#CBD2DF]">MIDI-kanaal</span>
                <select
                  value={config.midiChannel}
                  onChange={(e) => onUpdateConfig({ midiChannel: Number(e.target.value) })}
                  className="w-full h-9 px-2 rounded bg-[#111419] border border-[#2B313C] font-mono text-[#ECEEF2]"
                >
                  {Array.from({ length: 16 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      Ch {i + 1}{i + 1 === 10 ? ' (Drums)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[#CBD2DF]">Start-BPM</span>
                <input
                  type="number"
                  min={60}
                  max={200}
                  value={config.defaultBpm}
                  onChange={(e) => onUpdateConfig({ defaultBpm: Math.max(40, Math.min(240, Number(e.target.value) || 124)) })}
                  className="w-full h-9 px-2.5 rounded bg-[#111419] border border-[#2B313C] font-mono text-[#ECEEF2]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[#CBD2DF]">27-toets indeling</span>
              <select
                value={config.keyLayout}
                onChange={(e) => onUpdateConfig({ keyLayout: e.target.value as FirmwareConfig['keyLayout'] })}
                className="w-full h-9 px-2 rounded bg-[#111419] border border-[#2B313C] font-mono text-[#ECEEF2]"
              >
                <option value="tr-rec-16">TR-REC 16 (1-16 steps, 17-22 tracks)</option>
                <option value="chromatic-pads">Chromatische drum-pads</option>
                <option value="split-perf">Split (Steps + Live FX)</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[#CBD2DF]">TFT-scherm thema</span>
              <select
                value={config.oledTheme}
                onChange={(e) => onUpdateConfig({ oledTheme: e.target.value as FirmwareConfig['oledTheme'] })}
                className="w-full h-9 px-2 rounded bg-[#111419] border border-[#2B313C] font-mono text-[#ECEEF2]"
              >
                <option value="amber-dark">TR-6S Amber & Obsidiaan</option>
                <option value="phosphor-fm1">FM-1 Klassiek Geel</option>
                <option value="mono-green">Monochroom Groen</option>
              </select>
            </label>

            <div className="pt-2 border-t border-[#242933] space-y-2.5">
              {[
                { key: 'enableChokeGroup', label: 'CH/OH Choke-groep' },
                { key: 'enableMotionRec', label: 'Motion Recording (per stap)' },
                { key: 'enableSubSteps', label: 'Sub-steps / Ratchets' },
                { key: 'enableProbability', label: 'Probability per stap' },
                { key: 'softClipMaster', label: 'Master soft-clip limiter' },
              ].map((item) => {
                const k = item.key as keyof FirmwareConfig;
                return (
                  <label key={item.key} className="flex items-center justify-between cursor-pointer text-[#CBD2DF]">
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(config[k])}
                      onChange={(e) => onUpdateConfig({ [k]: e.target.checked })}
                      className="w-4 h-4 accent-[#F97316]"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Source File Browser + Viewer */}
        <div className="rounded-xl bg-[#16191F] border border-[#2A303B] overflow-hidden flex flex-col">
          {/* File tabs */}
          <div className="flex overflow-x-auto border-b border-[#242933] bg-[#111419]">
            {files.map((f) => {
              const active = f.path === selectedFile.path;
              return (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedPath(f.path)}
                  className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-mono border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#F97316] text-[#ECEEF2] bg-[#16191F]'
                      : 'border-transparent text-[#8B94A3] hover:text-[#CBD2DF]'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5" />
                  {f.path}
                </button>
              );
            })}
          </div>

          {/* File toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#242933] bg-[#16191F]">
            <div className="text-xs text-[#8B94A3]">
              <span className="font-mono text-[#ECEEF2]">{selectedFile.path}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>{selectedFile.description}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2B313C] bg-[#111419] text-xs text-[#CBD2DF] hover:text-white transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Gekopieerd' : 'Kopieer'}
              </button>
              <button
                type="button"
                onClick={handleDownloadSingle}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2B313C] bg-[#111419] text-xs text-[#CBD2DF] hover:text-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>

          {/* Code content */}
          <pre className="p-4 overflow-auto max-h-[560px] text-[12px] leading-relaxed font-mono text-[#D6DCE6] bg-[#0E1014]">
            <code>{selectedFile.content}</code>
          </pre>
        </div>
      </div>
    </section>
  );
};
