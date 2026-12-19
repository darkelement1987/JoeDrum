import React, { useState } from 'react';
import { Check, ExternalLink, Plug, Radio, Send } from 'lucide-react';
import { MidiLogEntry, TrackParams } from '../types/synth';
import { WebMidiStatus } from '../utils/webMidi';

interface MidiFlashViewProps {
  midiStatus: WebMidiStatus;
  onConnectMidi: () => void;
  onSelectInput: (id: string | null) => void;
  onSelectOutput: (id: string | null) => void;
  selectedInputId: string | null;
  selectedOutputId: string | null;
  midiChannel: number;
  midiLog: MidiLogEntry[];
  onClearLog: () => void;
  tracks: TrackParams[];
  onTestSendNote: (note: number, label: string) => void;
}

const CHECKLIST_ITEMS = [
  {
    id: 'audio',
    title: 'Audio & klank getest in browser',
    desc: 'Luister naar BD, SD, LT, HC, CH (met OH-choke) en Master FX op jouw koptelefoon of speakers.',
  },
  {
    id: 'seq',
    title: 'TR-6S workflow & Fill-in gecontroleerd',
    desc: 'Test variaties A–H, Sub-steps (ratchets), Probability, Motion Recording en Step Loop.',
  },
  {
    id: 'midi',
    title: 'USB-C Web MIDI verbinding geverifieerd',
    desc: 'Sluit de M-VAVE FM-1 aan via USB-C en test noten op kanaal 10 of met een extern MIDI-keyboard.',
  },
  {
    id: 'backup',
    title: 'Backup gemaakt van fabrieks-presets',
    desc: 'Exporteer eerst je originele FM-1 patches voordat je alternatieve firmware flasht via FM1 Workbench.',
  },
  {
    id: 'build',
    title: 'Firmware gecompileerd met m-vave/fm1_open',
    desc: 'Koppel de referentie-C-broncode in fm1_open/app/ en bouw op Windows met JieLi toolchain 2.5.3 (sdk/Build.ps1) naar een .fwsc-bestand.',
  },
];

export const MidiFlashView: React.FC<MidiFlashViewProps> = ({
  midiStatus,
  onConnectMidi,
  onSelectInput,
  onSelectOutput,
  selectedInputId,
  selectedOutputId,
  midiChannel,
  midiLog,
  onClearLog,
  tracks,
  onTestSendNote,
}) => {
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const toggleCheck = (id: string) => {
    setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Live Web MIDI Test Lab */}
        <div className="rounded-xl bg-[#16191F] border border-[#2A303B] p-5 md:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#ECEEF2]">
                Web MIDI Browser-test
              </h2>
              <p className="text-xs text-[#8B94A3] mt-0.5">
                Verbind een echte M-VAVE FM-1 of MIDI-controller via USB-C om triggers te testen.
              </p>
            </div>
            <button
              type="button"
              onClick={onConnectMidi}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F97316] text-[#0D0F12] text-xs font-semibold hover:bg-[#FB923C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plug className="w-3.5 h-3.5" />
              {midiStatus.connected ? 'Vernieuw MIDI' : 'Verbind Web MIDI'}
            </button>
          </div>

          {midiStatus.error && (
            <div className="rounded-lg border border-[#7F1D1D] bg-[#241315] px-3.5 py-2.5 text-xs text-[#FCA5A5]">
              {midiStatus.error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="block space-y-1">
              <span className="text-[#CBD2DF]">MIDI-ingang (bijv. controller)</span>
              <select
                value={selectedInputId ?? ''}
                onChange={(e) => onSelectInput(e.target.value || null)}
                className="w-full h-9 px-2.5 rounded bg-[#111419] border border-[#2B313C] font-mono text-[#ECEEF2]"
              >
                <option value="">Alle ingangen ({midiStatus.inputs.length})</option>
                {midiStatus.inputs.map((inp) => (
                  <option key={inp.id} value={inp.id}>
                    {inp.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[#CBD2DF]">MIDI-uitgang (bijv. M-VAVE FM-1)</span>
              <select
                value={selectedOutputId ?? ''}
                onChange={(e) => onSelectOutput(e.target.value || null)}
                className="w-full h-9 px-2.5 rounded bg-[#111419] border border-[#2B313C] font-mono text-[#ECEEF2]"
              >
                <option value="">Alle uitgangen ({midiStatus.outputs.length})</option>
                {midiStatus.outputs.map((out) => (
                  <option key={out.id} value={out.id}>
                    {out.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Direct note test pads */}
          <div>
            <div className="flex items-center justify-between text-xs text-[#8B94A3] mb-2">
              <span>Stuur test-noot op kanaal {midiChannel}</span>
              <span className="font-mono">GM Drum Notes</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {tracks.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => onTestSendNote(tr.midiNote, tr.shortLabel)}
                  className="flex flex-col items-center gap-0.5 py-2.5 rounded-lg border border-[#2B313C] bg-[#111419] hover:border-[#F97316] transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[#F97316]" />
                  <span className="font-mono text-xs font-semibold text-[#ECEEF2]">{tr.shortLabel}</span>
                  <span className="font-mono text-[10px] text-[#8B94A3]">Note {tr.midiNote}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Live MIDI log */}
          <div className="rounded-lg border border-[#242933] bg-[#0E1014] overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 border-b border-[#242933] text-xs">
              <span className="flex items-center gap-1.5 text-[#CBD2DF] font-mono">
                <Radio className="w-3.5 h-3.5 text-[#FACC15]" />
                MIDI Monitor ({midiLog.length})
              </span>
              {midiLog.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLog}
                  className="text-[#8B94A3] hover:text-white"
                >
                  Wis
                </button>
              )}
            </div>
            <div className="max-h-44 overflow-y-auto divide-y divide-[#1A1E25] font-mono text-[11px]">
              {midiLog.length === 0 ? (
                <div className="px-3 py-6 text-center text-[#6B7280]">
                  Nog geen MIDI-berichten ontvangen of verstuurd. Klik op een testpad hierboven of speel een noot op je controller.
                </div>
              ) : (
                midiLog.map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between px-3 py-1.5">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[#6B7280]">{entry.time}</span>
                      <span
                        className={
                          entry.direction === 'IN' ? 'text-[#4ADE80]' : 'text-[#F97316]'
                        }
                      >
                        {entry.direction}
                      </span>
                      <span className="text-[#ECEEF2]">{entry.type}</span>
                    </div>
                    <span className="text-[#9BA3B1]">{entry.detail}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Pre-Install Checklist & Honest Flashing Guide */}
        <div className="rounded-xl bg-[#16191F] border border-[#2A303B] p-5 md:p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#ECEEF2]">
              Checklist vóór installatie op FM-1
            </h2>
            <p className="text-xs text-[#8B94A3] mt-0.5">
              Doorloop deze stappen voordat je custom firmware flasht op je apparaat.
            </p>
          </div>

          <div className="space-y-2.5">
            {CHECKLIST_ITEMS.map((item) => {
              const done = Boolean(checked[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleCheck(item.id)}
                  className={`w-full text-left flex items-start gap-3 p-3 rounded-lg border transition-colors cursor-pointer ${
                    done
                      ? 'bg-[#121D16] border-[#166534]'
                      : 'bg-[#111419] border-[#242933] hover:border-[#3A4252]'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      done ? 'bg-[#16A34A] border-[#22C55E] text-white' : 'border-[#4B5563]'
                    }`}
                  >
                    {done && <Check className="w-3 h-3" />}
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-[#ECEEF2]">{item.title}</span>
                    <span className="block text-xs text-[#8B94A3] mt-0.5 leading-relaxed">
                      {item.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#242933] space-y-2.5 text-xs text-[#A2AAB8] leading-relaxed">
            <h3 className="text-sm font-medium text-[#ECEEF2]">Officiële FM-1 SDK & Flash-tools</h3>
            <p>
              De M-VAVE FM-1 draait op een JieLi <span className="font-mono text-[#ECEEF2]">AC7911B</span> chip en ondersteunt
              officieel custom firmware via de open-source <span className="font-mono text-[#ECEEF2]">m-vave/fm1_open</span> repository.
              Gebruik Chrome of Edge om je gecompileerde <span className="font-mono text-[#ECEEF2]">.fwsc</span> veilig over USB-C te flashen.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href="https://github.com/m-vave/fm1_open"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#F97316] hover:underline font-medium"
              >
                m-vave/fm1_open (GitHub)
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href="https://open.m-vave.com/fm1-workbench"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#F97316] hover:underline font-medium"
              >
                FM1 Workbench (Flasher)
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Hardware Pin / Mapping Reference Table */}
      <div className="rounded-xl bg-[#16191F] border border-[#2A303B] p-5 overflow-x-auto">
        <h3 className="font-display text-base font-semibold text-[#ECEEF2] mb-3">
          Overzicht knop- & MIDI-mapping (FM-1 ↔ TR-6S)
        </h3>
        <table className="w-full text-left text-xs min-w-[600px]">
          <thead>
            <tr className="border-b border-[#242933] text-[#8B94A3]">
              <th className="py-2 pr-4 font-medium">FM-1 Hardware</th>
              <th className="py-2 pr-4 font-medium">TR-6S Functie</th>
              <th className="py-2 pr-4 font-medium">MIDI / Kanaal {midiChannel}</th>
              <th className="py-2 font-medium">Opmerking</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E222A] text-[#CBD2DF]">
            <tr>
              <td className="py-2 pr-4 font-mono">16 witte toetsen (F3–G5)</td>
              <td className="py-2 pr-4">TR-REC Step Pads 01–16</td>
              <td className="py-2 pr-4 font-mono">Intern (seq)</td>
              <td className="py-2 text-[#8B94A3]">Schakelt stappen van de geselecteerde track</td>
            </tr>
            <tr>
              <td className="py-2 pr-4 font-mono">Zwarte toetsen F#3–F#4</td>
              <td className="py-2 pr-4">Track select & audition (BD–OH)</td>
              <td className="py-2 pr-4 font-mono">Noten 36, 38, 41, 39, 42, 46</td>
              <td className="py-2 text-[#8B94A3]">CH (42) dempt automatisch OH (46)</td>
            </tr>
            <tr>
              <td className="py-2 pr-4 font-mono">Zwarte toetsen G#4–F#5</td>
              <td className="py-2 pr-4">FILL · MUTE · VAR · HIT · CLR</td>
              <td className="py-2 pr-4 font-mono">Intern (perf)</td>
              <td className="py-2 text-[#8B94A3]">Houd G#4 ingedrukt voor Fill-in laag</td>
            </tr>
            <tr>
              <td className="py-2 pr-4 font-mono">Linkerpaneel (4 + OCT±)</td>
              <td className="py-2 pr-4">MASTER · SELECT · PRESETS · ALGO</td>
              <td className="py-2 pr-4 font-mono">Intern / Program</td>
              <td className="py-2 text-[#8B94A3]">OCT– / OCT+ wisselen variatie A–H</td>
            </tr>
            <tr>
              <td className="py-2 pr-4 font-mono">Rechter KNOB 1–4</td>
              <td className="py-2 pr-4">Tune, Decay, Color (FM), Drive</td>
              <td className="py-2 pr-4 font-mono">CC 20–23 (per modus)</td>
              <td className="py-2 text-[#8B94A3]">Neemt per stap op zodra REC actief is</td>
            </tr>
            <tr>
              <td className="py-2 pr-4 font-mono">2×6 matrix (FX–GLO / HOME–REC)</td>
              <td className="py-2 pr-4">Modi, opslaan & transport</td>
              <td className="py-2 pr-4 font-mono">CC 74 (DJ Filter in FX)</td>
              <td className="py-2 text-[#8B94A3]">Exacte volgorde van de echte FM-1</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
};
