export interface MidiPortInfo {
  id: string;
  name: string;
  manufacturer: string;
}

export interface WebMidiStatus {
  supported: boolean;
  connected: boolean;
  error?: string;
  inputs: MidiPortInfo[];
  outputs: MidiPortInfo[];
}

export class WebMidiManager {
  private access: MIDIAccess | null = null;
  private selectedInputId: string | null = null;
  private selectedOutputId: string | null = null;
  private onNoteOnCb?: (channel: number, note: number, velocity: number) => void;
  private onCcCb?: (channel: number, cc: number, value: number) => void;
  private onStateCb?: (status: WebMidiStatus) => void;

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public setCallbacks(cbs: {
    onNoteOn?: (channel: number, note: number, velocity: number) => void;
    onCc?: (channel: number, cc: number, value: number) => void;
    onStateChange?: (status: WebMidiStatus) => void;
  }) {
    this.onNoteOnCb = cbs.onNoteOn;
    this.onCcCb = cbs.onCc;
    this.onStateCb = cbs.onStateChange;
  }

  public async connect(): Promise<WebMidiStatus> {
    if (!this.isSupported()) {
      return {
        supported: false,
        connected: false,
        error: 'Web MIDI wordt niet ondersteund door deze browser. Gebruik Chrome of Edge.',
        inputs: [],
        outputs: [],
      };
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.access.onstatechange = () => {
        this.bindInputs();
        this.onStateCb?.(this.getStatus());
      };
      this.bindInputs();
      const status = this.getStatus();
      this.onStateCb?.(status);
      return status;
    } catch {
      const status: WebMidiStatus = {
        supported: true,
        connected: false,
        error: 'Toegang tot Web MIDI geweigerd of geblokkeerd door de browser/iframe-beveiliging.',
        inputs: [],
        outputs: [],
      };
      this.onStateCb?.(status);
      return status;
    }
  }

  public selectInput(id: string | null) {
    this.selectedInputId = id;
    this.bindInputs();
  }

  public selectOutput(id: string | null) {
    this.selectedOutputId = id;
  }

  private bindInputs() {
    if (!this.access) return;
    this.access.inputs.forEach((input) => {
      input.onmidimessage = null;
      if (!this.selectedInputId || input.id === this.selectedInputId) {
        input.onmidimessage = (evt) => this.handleMessage(evt);
      }
    });
  }

  private handleMessage(evt: MIDIMessageEvent) {
    if (!evt.data || evt.data.length < 3) return;
    const status = evt.data[0];
    const type = status & 0xf0;
    const channel = (status & 0x0f) + 1;
    const data1 = evt.data[1];
    const data2 = evt.data[2];

    if (type === 0x90 && data2 > 0) {
      this.onNoteOnCb?.(channel, data1, data2);
    } else if (type === 0xb0) {
      this.onCcCb?.(channel, data1, data2);
    }
  }

  public sendNoteOn(channel: number, note: number, velocity: number) {
    if (!this.access) return;
    const ch = Math.max(0, Math.min(15, channel - 1));
    const vel = Math.max(1, Math.min(127, Math.round(velocity)));
    this.access.outputs.forEach((out) => {
      if (!this.selectedOutputId || out.id === this.selectedOutputId) {
        out.send([0x90 | ch, note & 0x7f, vel]);
        setTimeout(() => {
          try {
            out.send([0x80 | ch, note & 0x7f, 0]);
          } catch {
            // port disconnected
          }
        }, 120);
      }
    });
  }

  public sendCc(channel: number, cc: number, value: number) {
    if (!this.access) return;
    const ch = Math.max(0, Math.min(15, channel - 1));
    this.access.outputs.forEach((out) => {
      if (!this.selectedOutputId || out.id === this.selectedOutputId) {
        out.send([0xb0 | ch, cc & 0x7f, Math.max(0, Math.min(127, Math.round(value)))]);
      }
    });
  }

  public getStatus(): WebMidiStatus {
    if (!this.access) {
      return {
        supported: this.isSupported(),
        connected: false,
        inputs: [],
        outputs: [],
      };
    }
    const inputs: MidiPortInfo[] = [];
    this.access.inputs.forEach((i) =>
      inputs.push({
        id: i.id,
        name: i.name || 'Onbekende MIDI-ingang',
        manufacturer: i.manufacturer || '—',
      })
    );
    const outputs: MidiPortInfo[] = [];
    this.access.outputs.forEach((o) =>
      outputs.push({
        id: o.id,
        name: o.name || 'Onbekende MIDI-uitgang',
        manufacturer: o.manufacturer || '—',
      })
    );
    return {
      supported: true,
      connected: true,
      inputs,
      outputs,
    };
  }
}

export const sharedMidiManager = new WebMidiManager();
