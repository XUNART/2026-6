export interface PianoKeyInfo {
  midi: number;
  noteName: string; // e.g., "C4", "F#4"
  pitchClass: number; // 0..11 (0 = C)
  octave: number;
  isBlack: boolean;
  xNorm: number; // 0..1 left position within visible range
  widthNorm: number; // 0..1 width within visible range
}

export interface KeyRangePreset {
  id: string;
  label: string;
  shortLabel: string;
  startMidi: number;
  endMidi: number;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

// Realistic black key horizontal offsets relative to the white key boundary
const BLACK_OFFSET_RATIO: Record<number, number> = {
  1: 0.62,  // C#
  3: 0.72,  // D#
  6: 0.60,  // F#
  8: 0.68,  // G#
  10: 0.76, // A#
};

export const KEY_RANGE_PRESETS: KeyRangePreset[] = [
  { id: 'full-88', label: '88 Keys (Full Grand)', shortLabel: '88键', startMidi: 21, endMidi: 108 },
  { id: '61-keys', label: '61 Keys (C2 - C7)', shortLabel: '61键', startMidi: 36, endMidi: 96 },
  { id: '37-keys', label: '37 Keys (C3 - C6)', shortLabel: '37键', startMidi: 48, endMidi: 84 },
  { id: '25-keys', label: '25 Keys (C4 - C6)', shortLabel: '25键', startMidi: 60, endMidi: 84 },
];

export function midiToNoteName(midi: number): string {
  const pitchClass = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[pitchClass]}${octave}`;
}

export function isBlackKey(midi: number): boolean {
  return BLACK_PITCH_CLASSES.has(((midi % 12) + 12) % 12);
}

export function buildKeyboardLayout(startMidi = 21, endMidi = 108): {
  keys: PianoKeyInfo[];
  whiteKeys: PianoKeyInfo[];
  blackKeys: PianoKeyInfo[];
  byMidi: Map<number, PianoKeyInfo>;
  whiteCount: number;
} {
  const whiteMidis: number[] = [];
  for (let m = startMidi; m <= endMidi; m++) {
    if (!isBlackKey(m)) {
      whiteMidis.push(m);
    }
  }

  const whiteCount = whiteMidis.length;
  const whiteWidth = 1 / whiteCount;
  const blackWidth = whiteWidth * 0.62;

  const whiteIndexMap = new Map<number, number>();
  whiteMidis.forEach((m, idx) => whiteIndexMap.set(m, idx));

  const keys: PianoKeyInfo[] = [];
  const whiteKeys: PianoKeyInfo[] = [];
  const blackKeys: PianoKeyInfo[] = [];
  const byMidi = new Map<number, PianoKeyInfo>();

  for (let m = startMidi; m <= endMidi; m++) {
    const pitchClass = ((m % 12) + 12) % 12;
    const octave = Math.floor(m / 12) - 1;
    const black = isBlackKey(m);

    let xNorm = 0;
    let widthNorm = whiteWidth;

    if (!black) {
      const wIdx = whiteIndexMap.get(m) ?? 0;
      xNorm = wIdx * whiteWidth;
      widthNorm = whiteWidth;
    } else {
      // Anchor relative to the preceding white key
      const prevWhiteIdx = whiteIndexMap.get(m - 1);
      if (prevWhiteIdx !== undefined) {
        const offsetRatio = BLACK_OFFSET_RATIO[pitchClass] ?? 0.66;
        xNorm = (prevWhiteIdx + offsetRatio) * whiteWidth - blackWidth * 0.5;
        widthNorm = blackWidth;
      } else {
        continue;
      }
    }

    const info: PianoKeyInfo = {
      midi: m,
      noteName: midiToNoteName(m),
      pitchClass,
      octave,
      isBlack: black,
      xNorm,
      widthNorm,
    };

    keys.push(info);
    byMidi.set(m, info);
    if (black) {
      blackKeys.push(info);
    } else {
      whiteKeys.push(info);
    }
  }

  return { keys, whiteKeys, blackKeys, byMidi, whiteCount };
}

// Ergonomic 2.5-octave QWERTY keyboard mapping relative to baseC (default C4 = 60, or shiftable)
export interface KeyBindingEntry {
  offset: number; // semitones from base C (e.g., baseMidi = 48 for C3)
  code: string;   // KeyboardEvent.code
  label: string;  // Display label on key
}

export const QWERTY_BINDINGS: KeyBindingEntry[] = [
  // Lower row (base octave, e.g. C3..E4)
  { offset: 0, code: 'KeyZ', label: 'Z' },
  { offset: 1, code: 'KeyS', label: 'S' },
  { offset: 2, code: 'KeyX', label: 'X' },
  { offset: 3, code: 'KeyD', label: 'D' },
  { offset: 4, code: 'KeyC', label: 'C' },
  { offset: 5, code: 'KeyV', label: 'V' },
  { offset: 6, code: 'KeyG', label: 'G' },
  { offset: 7, code: 'KeyB', label: 'B' },
  { offset: 8, code: 'KeyH', label: 'H' },
  { offset: 9, code: 'KeyN', label: 'N' },
  { offset: 10, code: 'KeyJ', label: 'J' },
  { offset: 11, code: 'KeyM', label: 'M' },
  { offset: 12, code: 'Comma', label: ',' },
  { offset: 13, code: 'KeyL', label: 'L' },
  { offset: 14, code: 'Period', label: '.' },
  { offset: 15, code: 'Semicolon', label: ';' },
  { offset: 16, code: 'Slash', label: '/' },

  // Upper row (base + 1 octave, e.g. C4..G5)
  { offset: 12, code: 'KeyQ', label: 'Q' },
  { offset: 13, code: 'Digit2', label: '2' },
  { offset: 14, code: 'KeyW', label: 'W' },
  { offset: 15, code: 'Digit3', label: '3' },
  { offset: 16, code: 'KeyE', label: 'E' },
  { offset: 17, code: 'KeyR', label: 'R' },
  { offset: 18, code: 'Digit5', label: '5' },
  { offset: 19, code: 'KeyT', label: 'T' },
  { offset: 20, code: 'Digit6', label: '6' },
  { offset: 21, code: 'KeyY', label: 'Y' },
  { offset: 22, code: 'Digit7', label: '7' },
  { offset: 23, code: 'KeyU', label: 'U' },
  { offset: 24, code: 'KeyI', label: 'I' },
  { offset: 25, code: 'Digit9', label: '9' },
  { offset: 26, code: 'KeyO', label: 'O' },
  { offset: 27, code: 'Digit0', label: '0' },
  { offset: 28, code: 'KeyP', label: 'P' },
  { offset: 29, code: 'BracketLeft', label: '[' },
  { offset: 30, code: 'Equal', label: '=' },
  { offset: 31, code: 'BracketRight', label: ']' },
];

export function getQwertyMap(baseOctaveMidi: number): {
  codeToMidi: Map<string, number>;
  midiToLabel: Map<number, string>;
} {
  const codeToMidi = new Map<string, number>();
  const midiToLabel = new Map<number, string>();

  for (const entry of QWERTY_BINDINGS) {
    const midi = baseOctaveMidi + entry.offset;
    if (midi >= 21 && midi <= 108) {
      codeToMidi.set(entry.code, midi);
      if (!midiToLabel.has(midi)) {
        midiToLabel.set(midi, entry.label);
      }
    }
  }
  return { codeToMidi, midiToLabel };
}
