export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

export interface WebMidiCallbacks {
  onDevicesChange: (devices: MidiDeviceInfo[]) => void;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
  onSustainChange: (active: boolean) => void;
}

class WebMidiController {
  private access: MIDIAccess | null = null;
  private callbacks: WebMidiCallbacks | null = null;
  private selectedDeviceId: string | 'all' = 'all';

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public async connect(callbacks: WebMidiCallbacks): Promise<{ ok: boolean; error?: string }> {
    this.callbacks = callbacks;

    if (!this.isSupported()) {
      return { ok: false, error: '当前浏览器不支持 Web MIDI API（建议使用 Chrome / Edge 桌面端）' };
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.bindInputs();
      this.access.onstatechange = () => {
        this.bindInputs();
      };
      return { ok: true };
    } catch {
      return { ok: false, error: '未获得 MIDI 设备访问权限' };
    }
  }

  public setSelectedDevice(id: string | 'all'): void {
    this.selectedDeviceId = id;
  }

  private bindInputs(): void {
    if (!this.access || !this.callbacks) return;

    const devices: MidiDeviceInfo[] = [];
    this.access.inputs.forEach((input) => {
      devices.push({
        id: input.id,
        name: input.name || 'MIDI Keyboard',
        manufacturer: input.manufacturer || 'Hardware Device',
      });
      input.onmidimessage = (ev: MIDIMessageEvent) => {
        if (this.selectedDeviceId !== 'all' && input.id !== this.selectedDeviceId) {
          return;
        }
        this.handleMessage(ev);
      };
    });

    this.callbacks.onDevicesChange(devices);
  }

  private handleMessage(ev: MIDIMessageEvent): void {
    if (!ev.data || ev.data.length < 2 || !this.callbacks) return;
    const status = ev.data[0] & 0xf0;
    const data1 = ev.data[1];
    const data2 = ev.data.length > 2 ? ev.data[2] : 0;

    if (status === 0x90 && data2 > 0) {
      if (data1 >= 21 && data1 <= 108) {
        this.callbacks.onNoteOn(data1, Math.max(0.15, Math.min(1, data2 / 127)));
      }
    } else if (status === 0x80 || (status === 0x90 && data2 === 0)) {
      if (data1 >= 21 && data1 <= 108) {
        this.callbacks.onNoteOff(data1);
      }
    } else if (status === 0xb0 && data1 === 64) {
      // Damper / Sustain pedal CC 64
      this.callbacks.onSustainChange(data2 >= 64);
    }
  }

  public disconnect(): void {
    if (this.access) {
      this.access.inputs.forEach((input) => {
        input.onmidimessage = null;
      });
      this.access.onstatechange = null;
    }
    this.access = null;
    this.callbacks?.onDevicesChange([]);
  }
}

export const webMidiController = new WebMidiController();
