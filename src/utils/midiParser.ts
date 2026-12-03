import type { ClassicalSong, NoteHand, SongNote } from '../data/classicalSongs';

interface RawTempoEvent {
  tick: number;
  usPerBeat: number;
}

interface RawNoteEvent {
  tick: number;
  durationTicks: number;
  midi: number;
  velocity: number;
  trackIndex: number;
  channel: number;
}

function readUint16BE(view: DataView, offset: number): number {
  return view.getUint16(offset, false);
}

function readUint32BE(view: DataView, offset: number): number {
  return view.getUint32(offset, false);
}

function readVLQ(bytes: Uint8Array, pos: { offset: number }): number {
  let value = 0;
  for (let i = 0; i < 4; i++) {
    if (pos.offset >= bytes.length) break;
    const b = bytes[pos.offset++];
    value = (value << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) break;
  }
  return value;
}

export function parseMidiFile(buffer: ArrayBuffer, fileName: string): ClassicalSong {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (bytes.length < 14) {
    throw new Error('MIDI 文件格式无效或过小');
  }

  // Verify MThd header
  const headerTag = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (headerTag !== 'MThd') {
    throw new Error('不是有效的标准 MIDI (.mid) 文件');
  }

  const headerLength = readUint32BE(view, 4);
  const trackCount = readUint16BE(view, 10);
  const division = readUint16BE(view, 12);

  if (division & 0x8000) {
    throw new Error('暂不支持 SMPTE 时间码格式的 MIDI 文件');
  }
  const ticksPerBeat = Math.max(1, division);

  let offset = 8 + headerLength;
  const tempoEvents: RawTempoEvent[] = [{ tick: 0, usPerBeat: 500000 }]; // Default 120 BPM
  const rawNotes: RawNoteEvent[] = [];

  for (let t = 0; t < trackCount && offset + 8 <= bytes.length; t++) {
    const chunkTag = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const chunkLength = readUint32BE(view, offset + 4);
    offset += 8;

    const trackEnd = Math.min(bytes.length, offset + chunkLength);
    if (chunkTag !== 'MTrk') {
      offset = trackEnd;
      continue;
    }

    const pos = { offset };
    let absTick = 0;
    let runningStatus = 0;
    // Map active note key: `${channel}:${midi}` -> { tick, velocity }
    const activeNotes = new Map<string, { tick: number; velocity: number }>();

    while (pos.offset < trackEnd) {
      const delta = readVLQ(bytes, pos);
      absTick += delta;
      if (pos.offset >= trackEnd) break;

      let status = bytes[pos.offset];
      if (status < 0x80) {
        if (runningStatus === 0) break;
        status = runningStatus;
      } else {
        pos.offset++;
        if (status < 0xf0) {
          runningStatus = status;
        }
      }

      if (status === 0xff) {
        // Meta Event
        if (pos.offset >= trackEnd) break;
        const metaType = bytes[pos.offset++];
        const metaLen = readVLQ(bytes, pos);
        if (metaType === 0x51 && metaLen === 3 && pos.offset + 3 <= trackEnd) {
          const usPerBeat =
            (bytes[pos.offset] << 16) |
            (bytes[pos.offset + 1] << 8) |
            bytes[pos.offset + 2];
          if (usPerBeat > 0) {
            tempoEvents.push({ tick: absTick, usPerBeat });
          }
        }
        pos.offset = Math.min(trackEnd, pos.offset + metaLen);
      } else if (status === 0xf0 || status === 0xf7) {
        // SysEx Event
        const sysLen = readVLQ(bytes, pos);
        pos.offset = Math.min(trackEnd, pos.offset + sysLen);
      } else {
        const eventType = status & 0xf0;
        const channel = status & 0x0f;

        if (eventType === 0xc0 || eventType === 0xd0) {
          // 1 data byte
          pos.offset = Math.min(trackEnd, pos.offset + 1);
        } else if (
          eventType === 0x80 ||
          eventType === 0x90 ||
          eventType === 0xa0 ||
          eventType === 0xb0 ||
          eventType === 0xe0
        ) {
          if (pos.offset + 2 > trackEnd) break;
          const data1 = bytes[pos.offset++];
          const data2 = bytes[pos.offset++];

          // Skip General MIDI percussion channel 10 (index 9)
          if (channel !== 9) {
            const key = `${channel}:${data1}`;
            if (eventType === 0x90 && data2 > 0) {
              const prev = activeNotes.get(key);
              if (prev) {
                rawNotes.push({
                  tick: prev.tick,
                  durationTicks: Math.max(1, absTick - prev.tick),
                  midi: data1,
                  velocity: prev.velocity,
                  trackIndex: t,
                  channel,
                });
              }
              activeNotes.set(key, { tick: absTick, velocity: data2 });
            } else if (eventType === 0x80 || (eventType === 0x90 && data2 === 0)) {
              const prev = activeNotes.get(key);
              if (prev) {
                rawNotes.push({
                  tick: prev.tick,
                  durationTicks: Math.max(1, absTick - prev.tick),
                  midi: data1,
                  velocity: prev.velocity,
                  trackIndex: t,
                  channel,
                });
                activeNotes.delete(key);
              }
            }
          }
        }
      }
    }

    // Close any unclosed notes at track end
    activeNotes.forEach((prev, key) => {
      const [chStr, midiStr] = key.split(':');
      rawNotes.push({
        tick: prev.tick,
        durationTicks: Math.max(ticksPerBeat * 0.5, absTick - prev.tick),
        midi: parseInt(midiStr, 10),
        velocity: prev.velocity,
        trackIndex: t,
        channel: parseInt(chStr, 10),
      });
    });

    offset = trackEnd;
  }

  if (rawNotes.length === 0) {
    throw new Error('该 MIDI 文件中未检测到钢琴音符轨道');
  }

  // Sort tempo events and build cumulative second lookup
  tempoEvents.sort((a, b) => a.tick - b.tick);
  const mergedTempo: Array<{ tick: number; sec: number; usPerBeat: number }> = [];
  let accSec = 0;
  let lastTick = 0;
  let curUsPerBeat = 500000;

  for (const te of tempoEvents) {
    if (te.tick > lastTick) {
      accSec += ((te.tick - lastTick) / ticksPerBeat) * (curUsPerBeat / 1_000_000);
      lastTick = te.tick;
    }
    curUsPerBeat = te.usPerBeat;
    if (mergedTempo.length > 0 && mergedTempo[mergedTempo.length - 1].tick === te.tick) {
      mergedTempo[mergedTempo.length - 1].usPerBeat = curUsPerBeat;
    } else {
      mergedTempo.push({ tick: te.tick, sec: accSec, usPerBeat: curUsPerBeat });
    }
  }

  const tickToSec = (targetTick: number): number => {
    let idx = 0;
    for (let i = 1; i < mergedTempo.length; i++) {
      if (mergedTempo[i].tick <= targetTick) idx = i;
      else break;
    }
    const seg = mergedTempo[idx];
    return seg.sec + ((targetTick - seg.tick) / ticksPerBeat) * (seg.usPerBeat / 1_000_000);
  };

  // Shift earliest note to start cleanly at 1.25s lead-in
  const minTick = rawNotes.reduce((min, n) => Math.min(min, n.tick), Infinity);
  const firstNoteSec = tickToSec(minTick);
  const leadOffset = 1.25 - firstNoteSec;

  const uniqueTracks = Array.from(new Set(rawNotes.map((n) => n.trackIndex)));
  const notes: SongNote[] = [];
  let maxEnd = 0;
  let nextId = 1;

  for (const rn of rawNotes) {
    if (rn.midi < 21 || rn.midi > 108) continue;
    const startSec = Math.max(0.5, tickToSec(rn.tick) + leadOffset);
    const endSec = Math.max(startSec + 0.08, tickToSec(rn.tick + rn.durationTicks) + leadOffset);
    const duration = Math.min(8, endSec - startSec);
    const velocity = Math.max(0.2, Math.min(1, rn.velocity / 127));

    let hand: NoteHand = 'right';
    if (uniqueTracks.length >= 2) {
      const tPos = uniqueTracks.indexOf(rn.trackIndex);
      if (tPos === 0) hand = velocity > 0.86 ? 'accent' : 'right';
      else if (tPos === 1) hand = 'left';
      else hand = rn.midi < 60 ? 'left' : 'right';
    } else {
      hand = rn.midi < 60 ? 'left' : velocity > 0.86 ? 'accent' : 'right';
    }

    notes.push({
      id: nextId++,
      midi: rn.midi,
      time: startSec,
      duration,
      velocity,
      hand,
    });

    if (startSec + duration > maxEnd) {
      maxEnd = startSec + duration;
    }
  }

  notes.sort((a, b) => a.time - b.time || a.midi - b.midi);

  const cleanTitle = fileName.replace(/\.(mid|midi)$/i, '').trim() || 'Imported MIDI';
  const primaryBpm = Math.round(60_000_000 / (mergedTempo[0]?.usPerBeat ?? 500000));

  return {
    id: `midi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle,
    titleCn: cleanTitle,
    composer: '本地 MIDI 导入',
    year: `${notes.length} 音符`,
    bpm: Math.max(30, Math.min(240, primaryBpm)),
    duration: maxEnd + 1.5,
    defaultTheme: 'embers',
    notes,
  };
}
