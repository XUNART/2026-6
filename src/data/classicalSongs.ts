import type { VisualThemeId } from '../types/piano';

export type NoteHand = 'left' | 'right' | 'accent';

export interface SongNote {
  id: number;
  midi: number;
  time: number;     // Start time in seconds
  duration: number; // Duration in seconds
  velocity: number; // 0..1
  hand: NoteHand;
}

export interface ClassicalSong {
  id: string;
  title: string;
  titleCn: string;
  composer: string;
  year: string;
  bpm: number;
  duration: number;
  defaultTheme: VisualThemeId;
  notes: SongNote[];
}

// Helper: convert note string like "C4", "F#5", "Bb3" to MIDI number
const PITCH_MAP: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1,
  D: 2, 'D#': 3, Eb: 3,
  E: 4, Fb: 4, 'E#': 5,
  F: 5, 'F#': 6, Gb: 6,
  G: 7, 'G#': 8, Ab: 8,
  A: 9, 'A#': 10, Bb: 10,
  B: 11, Cb: 11, 'B#': 0,
};

export function noteToMidi(note: string): number {
  const match = /^([A-G][#b]?)(-?\d+)$/.exec(note.trim());
  if (!match) return 60;
  const [, name, octStr] = match;
  const octave = parseInt(octStr, 10);
  const pc = PITCH_MAP[name] ?? 0;
  return (octave + 1) * 12 + pc;
}

interface RawBeatNote {
  n: string | string[]; // note name or chord array
  b: number;            // start beat (0-based)
  d: number;            // duration in beats
  h?: NoteHand;
  v?: number;
}

function compileSong(
  id: string,
  title: string,
  titleCn: string,
  composer: string,
  year: string,
  bpm: number,
  defaultTheme: 'embers' | 'magenta' | 'aurora',
  events: RawBeatNote[]
): ClassicalSong {
  const secPerBeat = 60 / bpm;
  const notes: SongNote[] = [];
  let nextId = 1;
  let maxEnd = 0;

  for (const ev of events) {
    const pitches = Array.isArray(ev.n) ? ev.n : [ev.n];
    const startSec = ev.b * secPerBeat + 1.2; // 1.2s lead-in so first notes visibly fall
    const durSec = Math.max(0.08, ev.d * secPerBeat);
    const hand: NoteHand = ev.h ?? 'right';
    const velocity = ev.v ?? (hand === 'left' ? 0.62 : 0.84);

    for (const p of pitches) {
      const midi = noteToMidi(p);
      notes.push({
        id: nextId++,
        midi,
        time: startSec,
        duration: durSec,
        velocity,
        hand,
      });
    }
    if (startSec + durSec > maxEnd) {
      maxEnd = startSec + durSec;
    }
  }

  notes.sort((a, b) => a.time - b.time || a.midi - b.midi);

  return {
    id,
    title,
    titleCn,
    composer,
    year,
    bpm,
    duration: maxEnd + 1.5,
    defaultTheme,
    notes,
  };
}

// 1. Für Elise — Ludwig van Beethoven (1810, Public Domain)
function buildFurElise(): ClassicalSong {
  const ev: RawBeatNote[] = [];
  const push = (n: string | string[], b: number, d: number, h: NoteHand = 'right', v?: number) =>
    ev.push({ n, b, d, h, v });

  // Helper for the iconic opening motif (3/8 time feel, 1 beat = eighth note)
  const addMotif = (offset: number, withEnding2: boolean) => {
    // Pickup E5 D#5
    push('E5', offset + 0, 0.95, 'right', 0.85);
    push('D#5', offset + 1, 0.95, 'right', 0.82);
    // Bar 1: E5 D#5 E5 B4 D5 C5
    push('E5', offset + 2, 0.95, 'right', 0.85);
    push('D#5', offset + 3, 0.95, 'right', 0.80);
    push('E5', offset + 4, 0.95, 'right', 0.84);
    push('B4', offset + 5, 0.95, 'right', 0.78);
    push('D5', offset + 6, 0.95, 'right', 0.82);
    push('C5', offset + 7, 0.95, 'right', 0.78);
    // Bar 2: A4 + LH A2 E3 A3
    push('A4', offset + 8, 1.9, 'right', 0.84);
    push('A2', offset + 8, 2.8, 'left', 0.60);
    push('E3', offset + 9, 1.8, 'left', 0.56);
    push('A3', offset + 10, 0.9, 'left', 0.58);
    push('C4', offset + 11, 0.95, 'right', 0.75);
    push('E4', offset + 12, 0.95, 'right', 0.78);
    push('A4', offset + 13, 0.95, 'right', 0.84);
    // Bar 3: B4 + LH E2 E3 G#3
    push('B4', offset + 14, 1.9, 'right', 0.85);
    push('E2', offset + 14, 2.8, 'left', 0.62);
    push('E3', offset + 15, 1.8, 'left', 0.56);
    push('G#3', offset + 16, 0.9, 'left', 0.58);
    push('E4', offset + 17, 0.95, 'right', 0.76);

    if (!withEnding2) {
      // Ending 1: G#4 B4 C5
      push('G#4', offset + 18, 0.95, 'right', 0.78);
      push('B4', offset + 19, 0.95, 'right', 0.80);
      // C5 + LH A2 E3 A3
      push('C5', offset + 20, 1.9, 'right', 0.86);
      push('A2', offset + 20, 2.8, 'left', 0.60);
      push('E3', offset + 21, 1.8, 'left', 0.56);
      push('A3', offset + 22, 0.9, 'left', 0.58);
      push('E4', offset + 23, 0.95, 'right', 0.76);
    } else {
      // Ending 2: C5 B4 A4
      push('C5', offset + 18, 0.95, 'right', 0.82);
      push('B4', offset + 19, 0.95, 'right', 0.78);
      push('A4', offset + 20, 2.2, 'right', 0.86);
      push('A2', offset + 20, 2.8, 'left', 0.62);
      push('E3', offset + 21, 1.8, 'left', 0.58);
      push('A3', offset + 22, 0.9, 'left', 0.58);
    }
  };

  addMotif(0, false);
  addMotif(24, true);

  // Section B (C major bridge: B4 C5 D5 -> E5 ...)
  let t = 47;
  push('B4', t, 0.95, 'right', 0.78);
  push('C5', t + 1, 0.95, 'right', 0.80);
  push('D5', t + 2, 0.95, 'right', 0.84);
  t += 3;
  // C major: E5 (held) + G4-F5-E5
  push('E5', t, 2.6, 'accent', 0.88);
  push('C3', t, 2.8, 'left', 0.62);
  push('G3', t + 1, 1.8, 'left', 0.56);
  push('C4', t + 2, 0.9, 'left', 0.58);
  push('G4', t + 3, 0.95, 'right', 0.74);
  push('F5', t + 4, 0.95, 'accent', 0.88);
  push('E5', t + 5, 0.95, 'right', 0.84);

  t += 6;
  // G major: D5 + F4-E5-D5
  push('D5', t, 2.6, 'accent', 0.86);
  push('G2', t, 2.8, 'left', 0.62);
  push('G3', t + 1, 1.8, 'left', 0.56);
  push('B3', t + 2, 0.9, 'left', 0.58);
  push('F4', t + 3, 0.95, 'right', 0.74);
  push('E5', t + 4, 0.95, 'accent', 0.86);
  push('D5', t + 5, 0.95, 'right', 0.82);

  t += 6;
  // A minor: C5 + E4-D5-C5
  push('C5', t, 2.6, 'accent', 0.86);
  push('A2', t, 2.8, 'left', 0.62);
  push('E3', t + 1, 1.8, 'left', 0.56);
  push('A3', t + 2, 0.9, 'left', 0.58);
  push('E4', t + 3, 0.95, 'right', 0.74);
  push('D5', t + 4, 0.95, 'accent', 0.86);
  push('C5', t + 5, 0.95, 'right', 0.82);

  t += 6;
  // E dominant cadence back to A minor motif
  push('B4', t, 2.4, 'right', 0.84);
  push('E2', t, 2.8, 'left', 0.64);
  push('E3', t + 1, 1.8, 'left', 0.58);
  push('E4', t + 2, 0.9, 'left', 0.58);
  push('E5', t + 3, 0.95, 'right', 0.80);
  push('E4', t + 4, 0.95, 'right', 0.72);
  push('E5', t + 5, 0.95, 'right', 0.80);
  push('D#5', t + 6, 0.95, 'right', 0.78);
  push('E5', t + 7, 0.95, 'right', 0.80);
  push('D#5', t + 8, 0.95, 'right', 0.78);

  // Return to A theme
  addMotif(t + 9, false);
  addMotif(t + 33, true);

  return compileSong(
    'fur-elise',
    'Für Elise',
    '致爱丽丝',
    'Ludwig van Beethoven',
    '1810',
    138,
    'embers',
    ev
  );
}

// 2. Moonlight Sonata 1st Movement (Excerpt) — Ludwig van Beethoven (1801, Public Domain)
function buildMoonlightSonata(): ClassicalSong {
  const ev: RawBeatNote[] = [];
  const push = (n: string | string[], b: number, d: number, h: NoteHand = 'right', v?: number) =>
    ev.push({ n, b, d, h, v });

  // 1 beat = quarter note; triplets = 1/3 beat each
  const addTripletBar = (
    barStart: number,
    bassNotes: string[],
    triplets: [string, string, string][],
    melody?: { note: string; beat: number; dur: number }[]
  ) => {
    push(bassNotes, barStart, 3.85, 'left', 0.58);
    for (let q = 0; q < 4; q++) {
      const grp = triplets[q] ?? triplets[0];
      for (let i = 0; i < 3; i++) {
        push(grp[i], barStart + q + i / 3, 0.34, 'right', 0.52);
      }
    }
    if (melody) {
      for (const m of melody) {
        push(m.note, barStart + m.beat, m.dur, 'accent', 0.84);
      }
    }
  };

  // Bar 1: C#m
  addTripletBar(0, ['C#2', 'C#3'], [
    ['G#3', 'C#4', 'E4'],
    ['G#3', 'C#4', 'E4'],
    ['G#3', 'C#4', 'E4'],
    ['G#3', 'C#4', 'E4'],
  ]);
  // Bar 2: C#m / B
  addTripletBar(4, ['B1', 'B2'], [
    ['G#3', 'C#4', 'E4'],
    ['G#3', 'C#4', 'E4'],
    ['G#3', 'C#4', 'E4'],
    ['G#3', 'C#4', 'E4'],
  ]);
  // Bar 3: A major -> F#m6
  addTripletBar(8, ['A1', 'A2'], [
    ['A3', 'C#4', 'E4'],
    ['A3', 'C#4', 'E4'],
    ['A3', 'D4', 'F#4'],
    ['A3', 'D4', 'F#4'],
  ]);
  // Bar 4: G#7 -> C#m
  addTripletBar(12, ['G#1', 'G#2'], [
    ['G#3', 'B#3', 'F#4'],
    ['G#3', 'C#4', 'E4'],
    ['G#3', 'C#4', 'D#4'],
    ['F#3', 'B#3', 'D#4'],
  ]);
  // Bar 5: C#m + iconic G#4 dotted melody entrance
  addTripletBar(
    16,
    ['C#2', 'C#3'],
    [
      ['G#3', 'C#4', 'E4'],
      ['G#3', 'C#4', 'E4'],
      ['G#3', 'C#4', 'E4'],
      ['G#3', 'C#4', 'E4'],
    ],
    [
      { note: 'G#4', beat: 3.0, dur: 0.72 },
      { note: 'G#4', beat: 3.68, dur: 0.34 },
    ]
  );
  // Bar 6: G#4 sustained
  addTripletBar(
    20,
    ['G#1', 'G#2'],
    [
      ['G#3', 'C#4', 'E4'],
      ['G#3', 'C#4', 'E4'],
      ['G#3', 'C#4', 'E4'],
      ['G#3', 'C#4', 'E4'],
    ],
    [
      { note: 'G#4', beat: 0, dur: 2.9 },
      { note: 'G#4', beat: 3.0, dur: 0.72 },
      { note: 'G#4', beat: 3.68, dur: 0.34 },
    ]
  );
  // Bar 7: A4 - A4
  addTripletBar(
    24,
    ['A1', 'A2'],
    [
      ['A3', 'C#4', 'E4'],
      ['A3', 'C#4', 'E4'],
      ['A3', 'C#4', 'E4'],
      ['A3', 'C#4', 'E4'],
    ],
    [
      { note: 'A4', beat: 0, dur: 1.9 },
      { note: 'A4', beat: 2.0, dur: 1.9 },
    ]
  );
  // Bar 8: G#4 - F#4 - G#4
  addTripletBar(
    28,
    ['F#1', 'F#2'],
    [
      ['A3', 'C#4', 'F#4'],
      ['A3', 'C#4', 'F#4'],
      ['G#3', 'C#4', 'E4'],
      ['G#3', 'B#3', 'D#4'],
    ],
    [
      { note: 'G#4', beat: 0, dur: 1.9 },
      { note: 'F#4', beat: 2.0, dur: 0.95 },
      { note: 'G#4', beat: 3.0, dur: 0.95 },
    ]
  );
  // Bar 9: E4 resolution + B4 lift
  addTripletBar(
    32,
    ['E2', 'E3'],
    [
      ['G#3', 'B3', 'E4'],
      ['G#3', 'B3', 'E4'],
      ['G#3', 'B3', 'E4'],
      ['G#3', 'B3', 'E4'],
    ],
    [
      { note: 'E4', beat: 0, dur: 2.8 },
      { note: 'B4', beat: 3.0, dur: 0.72 },
      { note: 'B4', beat: 3.68, dur: 0.34 },
    ]
  );
  // Bar 10: C5 -> B4
  addTripletBar(
    36,
    ['G#2', 'G#3'],
    [
      ['G#3', 'B3', 'E4'],
      ['G#3', 'B3', 'E4'],
      ['A3', 'C4', 'E4'],
      ['G#3', 'B3', 'E4'],
    ],
    [
      { note: 'C5', beat: 0, dur: 1.9 },
      { note: 'B4', beat: 2.0, dur: 1.9 },
    ]
  );
  // Bar 11: Final warm C#m arpeggio chord
  addTripletBar(
    40,
    ['C#2', 'C#3'],
    [
      ['G#3', 'C#4', 'E4'],
      ['G#3', 'C#4', 'E4'],
      ['G#3', 'C#4', 'E4'],
      ['G#3', 'C#4', 'E4'],
    ],
    [{ note: 'G#4', beat: 0, dur: 3.8 }]
  );

  return compileSong(
    'moonlight-sonata',
    'Moonlight Sonata (1st Mvt)',
    '月光奏鸣曲 第一乐章',
    'Ludwig van Beethoven',
    '1801',
    58,
    'magenta',
    ev
  );
}

// 3. Canon in D — Johann Pachelbel (c. 1680, Public Domain)
function buildCanonInD(): ClassicalSong {
  const ev: RawBeatNote[] = [];
  const push = (n: string | string[], b: number, d: number, h: NoteHand = 'right', v?: number) =>
    ev.push({ n, b, d, h, v });

  // Classic 8-chord progression (D - A - Bm - F#m - G - D - G - A), 2 beats each = 16 beats per cycle
  const addBassCycle = (start: number, arpeggiate: boolean) => {
    const prog: [string, string, string][] = [
      ['D2', 'A2', 'D3'],
      ['A1', 'E2', 'A2'],
      ['B1', 'F#2', 'B2'],
      ['F#1', 'C#2', 'F#2'],
      ['G1', 'D2', 'G2'],
      ['D2', 'A2', 'D3'],
      ['G1', 'D2', 'G2'],
      ['A1', 'E2', 'A2'],
    ];
    prog.forEach(([b1, b2, b3], idx) => {
      const t = start + idx * 2;
      if (!arpeggiate) {
        push([b1, b3], t, 1.9, 'left', 0.60);
      } else {
        push(b1, t, 1.85, 'left', 0.60);
        push(b2, t + 0.5, 0.9, 'left', 0.52);
        push(b3, t + 1.0, 0.9, 'left', 0.54);
        push(b2, t + 1.5, 0.5, 'left', 0.50);
      }
    });
  };

  // Cycle 1: Warm half-note melody
  addBassCycle(0, false);
  const cyc1 = ['F#5', 'E5', 'D5', 'C#5', 'B4', 'A4', 'B4', 'C#5'];
  cyc1.forEach((n, i) => push(n, i * 2, 1.9, 'right', 0.80));

  // Cycle 2: Harmonized melody + flowing bass
  addBassCycle(16, true);
  const cyc2 = ['D5', 'C#5', 'B4', 'A4', 'G4', 'F#4', 'G4', 'E4'];
  cyc2.forEach((n, i) => {
    push(n, 16 + i * 2, 1.85, 'right', 0.82);
    push(cyc1[i], 16 + i * 2, 1.85, 'accent', 0.72);
  });

  // Cycle 3: Classic quarter-note & eighth-note cascading variation
  addBassCycle(32, true);
  const cyc3Notes: [string, number, number][] = [
    ['D5', 0, 0.95], ['F#5', 1, 0.95],
    ['A5', 2, 0.95], ['G5', 3, 0.95],
    ['F#5', 4, 0.95], ['D5', 5, 0.95],
    ['F#5', 6, 0.95], ['E5', 7, 0.95],
    ['D5', 8, 0.95], ['B4', 9, 0.95],
    ['D5', 10, 0.95], ['A5', 11, 0.95],
    ['G5', 12, 0.95], ['B5', 13, 0.95],
    ['A5', 14, 0.95], ['G5', 15, 0.95],
  ];
  cyc3Notes.forEach(([n, b, d]) => push(n, 32 + b, d, 'right', 0.85));

  // Cycle 4: Iconic rapid 16th-note baroque cascade!
  addBassCycle(48, true);
  const run16: string[] = [
    'F#5', 'D5', 'E5', 'F#5', 'D5', 'F#5', 'A5', 'G5',
    'E5', 'C#5', 'D5', 'E5', 'C#5', 'E5', 'A5', 'G5',
    'F#5', 'D5', 'E5', 'F#5', 'D5', 'B4', 'D5', 'F#5',
    'E5', 'C#5', 'A4', 'C#5', 'F#5', 'E5', 'D5', 'C#5',
    'B4', 'G4', 'A4', 'B4', 'G4', 'B4', 'D5', 'C#5',
    'A4', 'F#4', 'G4', 'A4', 'D5', 'C#5', 'D5', 'F#5',
    'G5', 'B5', 'A5', 'G5', 'F#5', 'E5', 'D5', 'E5',
    'C#5', 'D5', 'E5', 'F#5', 'G5', 'F#5', 'E5', 'C#5',
  ];
  run16.forEach((n, idx) => {
    push(n, 48 + idx * 0.25, 0.27, idx % 4 === 0 ? 'accent' : 'right', idx % 4 === 0 ? 0.90 : 0.78);
  });

  // Final grand D major resolution chord
  push(['D2', 'A2', 'D3'], 64, 3.6, 'left', 0.68);
  push(['F#4', 'A4', 'D5', 'F#5'], 64, 3.6, 'accent', 0.88);

  return compileSong(
    'canon-in-d',
    'Canon in D',
    'D大调卡农',
    'Johann Pachelbel',
    '1680',
    76,
    'aurora',
    ev
  );
}

// 4. Clair de Lune (Opening Excerpt) — Claude Debussy (1905, Public Domain)
function buildClairDeLune(): ClassicalSong {
  const ev: RawBeatNote[] = [];
  const push = (n: string | string[], b: number, d: number, h: NoteHand = 'right', v?: number) =>
    ev.push({ n, b, d, h, v });

  // 9/8 gentle dreamy pulse (1 beat = eighth note, 9 beats per bar)
  // Bar 1: F5 - D5 (Db major: F4 + Ab4 / Db5)
  push(['F4', 'Ab4'], 2, 6.5, 'left', 0.48);
  push(['Ab5', 'F5'], 2, 2.8, 'right', 0.74);
  push(['F5', 'Db5'], 5, 3.8, 'right', 0.72);

  // Bar 2: Eb5 - Db5 - Eb5
  push(['Gb4', 'Bb4'], 9, 8.5, 'left', 0.50);
  push(['Gb5', 'Eb5'], 9, 2.8, 'right', 0.74);
  push(['F5', 'Db5'], 12, 1.5, 'right', 0.70);
  push(['Gb5', 'Eb5'], 13.5, 1.5, 'right', 0.72);
  push(['F5', 'Db5'], 15, 2.9, 'right', 0.68);

  // Bar 3: Db5 - C5 - Db5 - C5 - Bb4
  push(['F4', 'Ab4'], 18, 8.5, 'left', 0.48);
  push(['F5', 'Db5'], 18, 2.8, 'right', 0.72);
  push(['Eb5', 'C5'], 21, 1.5, 'right', 0.68);
  push(['F5', 'Db5'], 22.5, 1.5, 'right', 0.70);
  push(['Eb5', 'C5'], 24, 2.9, 'right', 0.66);

  // Bar 4: Bb4 - Ab4
  push(['Eb4', 'Gb4'], 27, 8.5, 'left', 0.48);
  push(['Db5', 'Bb4'], 27, 2.8, 'right', 0.72);
  push(['C5', 'Ab4'], 30, 1.5, 'right', 0.68);
  push(['Db5', 'Bb4'], 31.5, 1.5, 'right', 0.70);
  push(['C5', 'Ab4'], 33, 2.9, 'right', 0.66);

  // Bar 5: Deep Db bass + lush shimmering chord descent
  push(['Db2', 'Ab2', 'Db3'], 36, 8.5, 'left', 0.56);
  push(['Ab4', 'F5'], 37.5, 2.5, 'accent', 0.78);
  push(['Gb4', 'Eb5'], 40, 2.2, 'right', 0.74);
  push(['F4', 'Db5'], 42.2, 2.5, 'right', 0.72);

  // Bar 6: Flowing arpeggio wave (Un poco mosso feel)
  push('Db2', 45, 8.5, 'left', 0.58);
  const wave1 = ['Ab2', 'F3', 'Ab3', 'Db4', 'F4', 'Ab4', 'Db5', 'F5', 'Ab5'];
  wave1.forEach((n, i) => push(n, 45.4 + i * 0.65, 2.2, i < 4 ? 'left' : 'accent', 0.56 + i * 0.03));

  // Bar 7: Gentle Gb major / Eb minor arpeggio resolution
  push('Gb2', 54, 8.5, 'left', 0.56);
  const wave2 = ['Db3', 'Gb3', 'Bb3', 'Db4', 'Gb4', 'Bb4', 'Eb5', 'Db5', 'Bb4'];
  wave2.forEach((n, i) => push(n, 54.4 + i * 0.65, 2.4, i < 4 ? 'left' : 'right', 0.54 + i * 0.02));

  // Final sustained Db major chord
  push(['Db2', 'Ab2', 'F3'], 63, 6.0, 'left', 0.58);
  push(['Ab4', 'Db5', 'F5'], 63.1, 6.0, 'accent', 0.78);

  return compileSong(
    'clair-de-lune',
    'Clair de Lune',
    '月光曲',
    'Claude Debussy',
    '1905',
    112,
    'aurora',
    ev
  );
}

// 5. Nocturne Op. 9 No. 2 — Frédéric Chopin (1832, Public Domain)
function buildChopinNocturne(): ClassicalSong {
  const ev: RawBeatNote[] = [];
  const push = (n: string | string[], b: number, d: number, h: NoteHand = 'right', v?: number) =>
    ev.push({ n, b, d, h, v });

  // 12/8 waltz-like nocturne (grouped in 4 beats of 3 eighth notes; 1 beat = dotted quarter = 3 eighths)
  const addWaltzGroup = (start: number, bass: string, chord1: string[], chord2: string[]) => {
    push(bass, start, 1.0, 'left', 0.60);
    push(chord1, start + 1 / 3, 0.35, 'left', 0.48);
    push(chord2, start + 2 / 3, 0.35, 'left', 0.48);
  };

  // Pickup Bb4
  push('Bb4', 0, 0.9, 'right', 0.72);

  // Bar 1: Eb major (G5... F5-G5-F5-Eb5)
  addWaltzGroup(1, 'Eb2', ['G3', 'Bb3', 'Eb4'], ['G3', 'Bb3', 'Eb4']);
  push('G5', 1, 1.9, 'accent', 0.86);
  addWaltzGroup(2, 'G2', ['Bb3', 'Eb4', 'G4'], ['Bb3', 'Eb4', 'G4']);
  addWaltzGroup(3, 'C3', ['G3', 'Bb3', 'Eb4'], ['G3', 'Bb3', 'Eb4']);
  push('F5', 3, 0.33, 'right', 0.78);
  push('G5', 3.33, 0.33, 'right', 0.82);
  push('F5', 3.66, 0.33, 'right', 0.76);
  addWaltzGroup(4, 'G2', ['Bb3', 'D4', 'F4'], ['Bb3', 'D4', 'F4']);
  push('Eb5', 4, 0.95, 'right', 0.80);

  // Bar 2: C5 -> G4 -> Bb4 -> Ab4
  addWaltzGroup(5, 'Ab2', ['Eb3', 'Ab3', 'C4'], ['Eb3', 'Ab3', 'C4']);
  push('C5', 5, 1.9, 'right', 0.82);
  addWaltzGroup(6, 'Bb2', ['D3', 'Ab3', 'Bb3'], ['D3', 'Ab3', 'Bb3']);
  addWaltzGroup(7, 'Eb2', ['G3', 'Bb3', 'Eb4'], ['G3', 'Bb3', 'Eb4']);
  push('Bb4', 7, 0.95, 'right', 0.78);
  addWaltzGroup(8, 'C3', ['Eb3', 'Ab3', 'C4'], ['Eb3', 'Ab3', 'C4']);
  push('Ab4', 8, 0.95, 'right', 0.76);

  // Bar 3: G4 -> C5 -> Bb4 -> G5 (soaring octave leap)
  addWaltzGroup(9, 'Bb2', ['Eb3', 'G3', 'Bb3'], ['Eb3', 'G3', 'Bb3']);
  push('G4', 9, 1.8, 'right', 0.78);
  addWaltzGroup(10, 'Bb2', ['D3', 'F3', 'Ab3'], ['D3', 'F3', 'Ab3']);
  push('Bb4', 10.66, 0.34, 'right', 0.76);
  addWaltzGroup(11, 'Eb2', ['G3', 'Bb3', 'Eb4'], ['G3', 'Bb3', 'Eb4']);
  push('G5', 11, 1.9, 'accent', 0.88);
  addWaltzGroup(12, 'G2', ['Bb3', 'Eb4', 'G4'], ['Bb3', 'Eb4', 'G4']);

  // Bar 4: Ornate Chopin turn (F5-G5-Ab5-G5-F5-Eb5-D5-C5)
  addWaltzGroup(13, 'F2', ['C3', 'F3', 'A3'], ['C3', 'F3', 'A3']);
  push('D6', 13, 0.9, 'accent', 0.88);
  push('C6', 13.66, 0.34, 'right', 0.84);
  addWaltzGroup(14, 'Bb2', ['D3', 'F3', 'Bb3'], ['D3', 'F3', 'Bb3']);
  push('Bb5', 14, 0.95, 'right', 0.84);
  push('Ab5', 14.5, 0.48, 'right', 0.80);
  addWaltzGroup(15, 'Bb2', ['D3', 'Ab3', 'Bb3'], ['D3', 'Ab3', 'Bb3']);
  push('G5', 15, 0.45, 'right', 0.82);
  push('F5', 15.45, 0.45, 'right', 0.78);
  addWaltzGroup(16, 'Eb2', ['G3', 'Bb3', 'Eb4'], ['G3', 'Bb3', 'Eb4']);
  push('Eb5', 16, 1.8, 'accent', 0.86);

  return compileSong(
    'chopin-nocturne',
    'Nocturne Op. 9 No. 2',
    '夜曲 Op.9 No.2',
    'Frédéric Chopin',
    '1832',
    52,
    'magenta',
    ev
  );
}

// 6. Rondo Alla Turca (Turkish March) — W. A. Mozart (1783, Public Domain)
function buildTurkishMarch(): ClassicalSong {
  const ev: RawBeatNote[] = [];
  const push = (n: string | string[], b: number, d: number, h: NoteHand = 'right', v?: number) =>
    ev.push({ n, b, d, h, v });

  // Crisp 2/4 march (1 beat = quarter note, 16th = 0.25 beat)
  const addMarchBass = (b: number, root: string, chord: string[]) => {
    push(root, b, 0.45, 'left', 0.65);
    push(chord, b + 0.5, 0.42, 'left', 0.54);
  };

  // Phrase 1: B4 A4 G#4 A4 -> C5 ...
  const p1 = (off: number) => {
    push('B4', off + 0, 0.23, 'right', 0.82);
    push('A4', off + 0.25, 0.23, 'right', 0.78);
    push('G#4', off + 0.5, 0.23, 'right', 0.76);
    push('A4', off + 0.75, 0.23, 'right', 0.80);
    push('C5', off + 1.0, 0.9, 'accent', 0.88);
    addMarchBass(off + 1.0, 'A2', ['C3', 'E3', 'A3']);

    push('D5', off + 2.0, 0.23, 'right', 0.84);
    push('C5', off + 2.25, 0.23, 'right', 0.80);
    push('B4', off + 2.5, 0.23, 'right', 0.78);
    push('C5', off + 2.75, 0.23, 'right', 0.82);
    push('E5', off + 3.0, 0.9, 'accent', 0.90);
    addMarchBass(off + 3.0, 'A2', ['C3', 'E3', 'A3']);

    push('F5', off + 4.0, 0.23, 'right', 0.86);
    push('E5', off + 4.25, 0.23, 'right', 0.82);
    push('D#5', off + 4.5, 0.23, 'right', 0.80);
    push('E5', off + 4.75, 0.23, 'right', 0.84);

    push('B5', off + 5.0, 0.23, 'accent', 0.92);
    push('A5', off + 5.25, 0.23, 'right', 0.86);
    push('G#5', off + 5.5, 0.23, 'right', 0.84);
    push('A5', off + 5.75, 0.23, 'right', 0.88);
    addMarchBass(off + 5.0, 'A2', ['C3', 'E3', 'A3']);

    push('B5', off + 6.0, 0.23, 'accent', 0.92);
    push('A5', off + 6.25, 0.23, 'right', 0.86);
    push('G#5', off + 6.5, 0.23, 'right', 0.84);
    push('A5', off + 6.75, 0.23, 'right', 0.88);
    addMarchBass(off + 6.0, 'A2', ['C3', 'E3', 'A3']);

    push('C6', off + 7.0, 0.9, 'accent', 0.94);
    addMarchBass(off + 7.0, 'A2', ['C3', 'E3', 'A3']);
    push('A5', off + 8.0, 0.45, 'right', 0.88);
    push('C6', off + 8.5, 0.45, 'accent', 0.90);
    addMarchBass(off + 8.0, 'A2', ['C3', 'E3', 'A3']);

    // Descending octave runs
    push(['G5', 'B5'], off + 9.0, 0.45, 'right', 0.84);
    push(['F#5', 'A5'], off + 9.5, 0.45, 'right', 0.82);
    addMarchBass(off + 9.0, 'E2', ['B2', 'E3', 'G3']);

    push(['E5', 'G5'], off + 10.0, 0.45, 'right', 0.82);
    push(['F#5', 'A5'], off + 10.5, 0.45, 'right', 0.84);
    addMarchBass(off + 10.0, 'B2', ['F#3', 'B3']);

    push(['G5', 'B5'], off + 11.0, 0.45, 'accent', 0.88);
    push(['F#5', 'A5'], off + 11.5, 0.45, 'right', 0.84);
    addMarchBass(off + 11.0, 'E2', ['B2', 'E3', 'G3']);

    push(['E5', 'G5'], off + 12.0, 0.45, 'right', 0.82);
    push(['D#5', 'F#5'], off + 12.5, 0.45, 'right', 0.80);
    addMarchBass(off + 12.0, 'B2', ['D#3', 'F#3', 'B3']);

    push('E5', off + 13.0, 0.95, 'accent', 0.88);
    addMarchBass(off + 13.0, 'E2', ['G#2', 'B2', 'E3']);
  };

  p1(0);

  // Classic A major triumphant coda!
  let t = 14.5;
  const codaRun: [string[], number, number][] = [
    [['C#5', 'A5'], 0, 0.48],
    [['D5', 'B5'], 0.5, 0.48],
    [['E5', 'C#6'], 1.0, 0.9],
    [['E5', 'C#6'], 2.0, 0.9],
    [['E5', 'C#6'], 3.0, 0.45],
    [['D5', 'B5'], 3.5, 0.45],
    [['C#5', 'A5'], 4.0, 0.45],
    [['B4', 'G#5'], 4.5, 0.45],
    [['A4', 'A5'], 5.0, 1.4],
  ];
  codaRun.forEach(([ch, b, d]) => {
    push(ch, t + b, d, 'accent', 0.92);
  });
  addMarchBass(t + 1, 'A2', ['C#3', 'E3', 'A3']);
  addMarchBass(t + 2, 'A2', ['C#3', 'E3', 'A3']);
  addMarchBass(t + 3, 'E2', ['G#2', 'B2', 'E3']);
  addMarchBass(t + 4, 'E2', ['G#2', 'B2', 'E3']);
  push(['A1', 'A2', 'C#3', 'E3'], t + 5, 1.5, 'left', 0.72);

  return compileSong(
    'turkish-march',
    'Rondo Alla Turca',
    '土耳其进行曲',
    'Wolfgang Amadeus Mozart',
    '1783',
    126,
    'embers',
    ev
  );
}

export const CLASSICAL_SONGS: ClassicalSong[] = [
  buildFurElise(),
  buildMoonlightSonata(),
  buildCanonInD(),
  buildClairDeLune(),
  buildChopinNocturne(),
  buildTurkishMarch(),
];
