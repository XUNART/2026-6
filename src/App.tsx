import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Music,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Circle,
  Square,
  Upload,
  Maximize2,
  Minimize2,
  Palette,
  Shuffle,
} from 'lucide-react';
import { pianoSynth } from './audio/pianoSynth';
import {
  CLASSICAL_SONGS,
  type ClassicalSong,
  type NoteHand,
  type SongNote,
} from './data/classicalSongs';
import {
  buildKeyboardLayout,
  getQwertyMap,
  KEY_RANGE_PRESETS,
  midiToNoteName,
  type KeyRangePreset,
} from './data/keyboardLayout';
import { parseMidiFile } from './utils/midiParser';
import { webMidiController, type MidiDeviceInfo } from './utils/webMidi';
import { ParticleStage } from './components/ParticleStage';
import { PianoKeyboard } from './components/PianoKeyboard';
import { SettingsDrawer } from './components/SettingsDrawer';
import { PracticeSummaryModal } from './components/PracticeSummaryModal';
import {
  VISUAL_THEMES,
  pickRandomThemeId,
  type ActiveKeyVisual,
  type InstrumentId,
  type ParticleDensityId,
  type PlayMode,
  type PracticeJudgmentEvent,
  type PracticeStats,
  type StageEffectsConfig,
  type VisualThemeId,
} from './types/piano';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export default function App() {
  const [rangePreset, setRangePreset] = useState<KeyRangePreset>(KEY_RANGE_PRESETS[0]);
  const [rangeOffsetSemitones, setRangeOffsetSemitones] = useState<number>(0);

  const [songs, setSongs] = useState<ClassicalSong[]>(CLASSICAL_SONGS);
  const [currentSong, setCurrentSong] = useState<ClassicalSong>(CLASSICAL_SONGS[0]);
  const [playMode, setPlayMode] = useState<PlayMode>('demo');
  const [waitMode, setWaitMode] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [tempo, setTempo] = useState<number>(1.0);
  const [score, setScore] = useState<number>(0);

  const [instrument, setInstrument] = useState<InstrumentId>('grand');
  const [themeId, setThemeId] = useState<VisualThemeId>(() => pickRandomThemeId());
  const [density, setDensity] = useState<ParticleDensityId>('max');
  const [effects, setEffects] = useState<StageEffectsConfig>({
    shockwaves: true,
    starryStrings: true,
  });

  const [sustain, setSustain] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.82);
  const [muted, setMuted] = useState<boolean>(false);

  const [qwertyBaseMidi, setQwertyBaseMidi] = useState<number>(48); // C3
  const [showKeyLabels, setShowKeyLabels] = useState<boolean>(true);
  const [showNoteNames, setShowNoteNames] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [colorMenuOpen, setColorMenuOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Practice State
  const [practiceHintMidis, setPracticeHintMidis] = useState<Set<number>>(() => new Set());
  const [practiceStats, setPracticeStats] = useState<PracticeStats>({
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfect: 0,
    great: 0,
    good: 0,
    miss: 0,
    totalNotes: CLASSICAL_SONGS[0].notes.length,
    finished: false,
  });
  const [lastJudgment, setLastJudgment] = useState<PracticeJudgmentEvent | null>(null);

  // Recording State
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingCount, setRecordingCount] = useState<number>(0);
  const recordingRef = useRef<{
    active: boolean;
    startMs: number;
    openNotes: Map<number, { startSec: number; velocity: number }>;
    finishedNotes: SongNote[];
    nextId: number;
  }>({
    active: false,
    startMs: 0,
    openNotes: new Map(),
    finishedNotes: [],
    nextId: 1,
  });

  // MIDI Import & Drag State
  const [midiImportError, setMidiImportError] = useState<string | null>(null);
  const [isDraggingMidi, setIsDraggingMidi] = useState<boolean>(false);

  // Web MIDI Hardware State
  const [midiSupported] = useState<boolean>(() => webMidiController.isSupported());
  const [midiConnected, setMidiConnected] = useState<boolean>(false);
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [selectedMidiDeviceId, setSelectedMidiDeviceId] = useState<string | 'all'>('all');
  const [midiError, setMidiError] = useState<string | null>(null);

  // Active key maps
  const [autoActiveVisuals, setAutoActiveVisuals] = useState<Map<number, ActiveKeyVisual>>(
    () => new Map()
  );
  const [userActiveNotes, setUserActiveNotes] = useState<
    Map<number, { startTime: number; velocity: number }>
  >(() => new Map());

  const playbackTimeRef = useRef<number>(0);
  const burstTriggerRef = useRef<
    Array<{ midi: number; velocity: number; hand: NoteHand | 'user' }>
  >([]);
  const practiceHitQueueRef = useRef<Array<{ midi: number; velocity: number }>>([]);
  const pressedKeyboardCodesRef = useRef<Map<string, number>>(new Map());

  // Compute effective visible MIDI range (default 88 full keys A0..C8)
  const { visibleStartMidi, visibleEndMidi } = useMemo(() => {
    if (rangePreset.id === 'full-88') {
      return { visibleStartMidi: 21, visibleEndMidi: 108 };
    }
    const span = rangePreset.endMidi - rangePreset.startMidi;
    let start = rangePreset.startMidi + rangeOffsetSemitones;
    start = Math.max(24, Math.min(108 - span, start));
    return { visibleStartMidi: start, visibleEndMidi: start + span };
  }, [rangePreset, rangeOffsetSemitones]);

  const layout = useMemo(
    () => buildKeyboardLayout(visibleStartMidi, visibleEndMidi),
    [visibleStartMidi, visibleEndMidi]
  );

  const { codeToMidi, midiToLabel } = useMemo(
    () => getQwertyMap(qwertyBaseMidi),
    [qwertyBaseMidi]
  );

  // Sync audio parameters
  useEffect(() => {
    pianoSynth.setInstrument(instrument);
  }, [instrument]);

  useEffect(() => {
    pianoSynth.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    pianoSynth.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    pianoSynth.setSustain(sustain);
  }, [sustain]);

  // Sync browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const rootEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        if (rootEl.requestFullscreen) await rootEl.requestFullscreen();
        else if (rootEl.webkitRequestFullscreen) await rootEl.webkitRequestFullscreen();
      }
    } catch {
      // Ignore if environment iframe disallows fullscreen
    }
  }, []);

  // Clear judgment flash after 900ms
  useEffect(() => {
    if (!lastJudgment) return;
    const timer = window.setTimeout(() => {
      setLastJudgment((prev) => (prev && prev.id === lastJudgment.id ? null : prev));
    }, 900);
    return () => window.clearTimeout(timer);
  }, [lastJudgment]);

  const handleUserNoteOn = useCallback((midi: number, velocity = 0.85) => {
    setHasInteracted(true);
    pianoSynth.unlock();
    pianoSynth.noteOn(midi, velocity);

    burstTriggerRef.current.push({ midi, velocity, hand: 'user' });
    practiceHitQueueRef.current.push({ midi, velocity });

    if (recordingRef.current.active) {
      const nowSec = (performance.now() - recordingRef.current.startMs) / 1000;
      recordingRef.current.openNotes.set(midi, { startSec: nowSec, velocity });
    }

    setUserActiveNotes((prev) => {
      const next = new Map(prev);
      next.set(midi, { startTime: performance.now(), velocity });
      return next;
    });
  }, []);

  const handleUserNoteOff = useCallback((midi: number) => {
    pianoSynth.noteOff(midi);

    if (recordingRef.current.active) {
      const open = recordingRef.current.openNotes.get(midi);
      if (open) {
        recordingRef.current.openNotes.delete(midi);
        const endSec = (performance.now() - recordingRef.current.startMs) / 1000;
        const duration = Math.max(0.1, endSec - open.startSec);
        recordingRef.current.finishedNotes.push({
          id: recordingRef.current.nextId++,
          midi,
          time: open.startSec + 1.2,
          duration,
          velocity: open.velocity,
          hand: midi < 60 ? 'left' : 'right',
        });
      }
    }

    setUserActiveNotes((prev) => {
      if (!prev.has(midi)) return prev;
      const next = new Map(prev);
      next.delete(midi);
      return next;
    });
  }, []);

  const handleAutoNoteOn = useCallback((midi: number, velocity: number) => {
    pianoSynth.noteOn(midi, velocity);
  }, []);

  const handleAutoNoteOff = useCallback((midi: number) => {
    pianoSynth.noteOff(midi);
  }, []);

  const handleStartSong = useCallback(
    (song: ClassicalSong, targetMode?: PlayMode) => {
      setHasInteracted(true);
      pianoSynth.unlock();
      pianoSynth.stopAll();
      setCurrentSong(song);
      setPlayMode(targetMode ?? (playMode === 'practice' ? 'practice' : 'demo'));
      playbackTimeRef.current = 0;
      setCurrentTime(0);
      setAutoActiveVisuals(new Map());
      setPracticeHintMidis(new Set());
      setIsPlaying(true);
    },
    [playMode]
  );

  const handleTogglePlay = useCallback(() => {
    setHasInteracted(true);
    pianoSynth.unlock();

    if (playMode === 'free') {
      setPlayMode('demo');
      playbackTimeRef.current = 0;
      setCurrentTime(0);
      setIsPlaying(true);
      return;
    }

    setIsPlaying((prev) => {
      if (prev) {
        pianoSynth.stopAll();
        setAutoActiveVisuals(new Map());
        return false;
      }
      if (playbackTimeRef.current >= currentSong.duration - 0.1) {
        playbackTimeRef.current = 0;
        setCurrentTime(0);
      }
      return true;
    });
  }, [playMode, currentSong.duration]);

  const handleRestart = useCallback(() => {
    setHasInteracted(true);
    pianoSynth.unlock();
    pianoSynth.stopAll();
    playbackTimeRef.current = 0;
    setCurrentTime(0);
    setAutoActiveVisuals(new Map());
    setPracticeHintMidis(new Set());
    if (playMode === 'free') setPlayMode('demo');
    setIsPlaying(true);
  }, [playMode]);

  const handleScrub = useCallback((nextSec: number) => {
    pianoSynth.stopAll();
    playbackTimeRef.current = nextSec;
    setCurrentTime(nextSec);
    setAutoActiveVisuals(new Map());
  }, []);

  const handleSongEnd = useCallback(() => {
    pianoSynth.stopAll();
    setIsPlaying(false);
    setAutoActiveVisuals(new Map());
    setPracticeHintMidis(new Set());
  }, []);

  const handleModeSwitch = useCallback((mode: PlayMode) => {
    setHasInteracted(true);
    pianoSynth.unlock();
    pianoSynth.stopAll();
    setAutoActiveVisuals(new Map());
    setPracticeHintMidis(new Set());

    if (mode === 'free') {
      setIsPlaying(false);
      setPlayMode('free');
    } else {
      setPlayMode(mode);
      playbackTimeRef.current = 0;
      setCurrentTime(0);
      setIsPlaying(true);
    }
  }, []);

  // Recording start/stop -> turns performance into a playable song with particles
  const handleToggleRecording = useCallback(() => {
    setHasInteracted(true);
    pianoSynth.unlock();

    if (!isRecording) {
      if (playMode !== 'free') {
        pianoSynth.stopAll();
        setIsPlaying(false);
        setAutoActiveVisuals(new Map());
        setPlayMode('free');
      }
      recordingRef.current = {
        active: true,
        startMs: performance.now(),
        openNotes: new Map(),
        finishedNotes: [],
        nextId: 1,
      };
      setIsRecording(true);
    } else {
      const rec = recordingRef.current;
      rec.active = false;
      const endSec = (performance.now() - rec.startMs) / 1000;

      rec.openNotes.forEach((open, midi) => {
        rec.finishedNotes.push({
          id: rec.nextId++,
          midi,
          time: open.startSec + 1.2,
          duration: Math.max(0.15, endSec - open.startSec),
          velocity: open.velocity,
          hand: midi < 60 ? 'left' : 'right',
        });
      });
      rec.openNotes.clear();
      setIsRecording(false);

      if (rec.finishedNotes.length > 0) {
        const sorted = [...rec.finishedNotes].sort((a, b) => a.time - b.time);
        const firstTime = sorted[0].time;
        const shift = 1.2 - firstTime;
        let maxEnd = 0;
        const normalized = sorted.map((n, idx) => {
          const t = n.time + shift;
          if (t + n.duration > maxEnd) maxEnd = t + n.duration;
          return { ...n, id: idx + 1, time: t };
        });

        const nextNum = recordingCount + 1;
        setRecordingCount(nextNum);

        const recordedSong: ClassicalSong = {
          id: `recording-${Date.now()}`,
          title: `My Recording #${nextNum}`,
          titleCn: `我的演奏 #${nextNum}`,
          composer: '实时录制作品',
          year: `${normalized.length} 音符`,
          bpm: 120,
          duration: maxEnd + 1.5,
          defaultTheme: themeId,
          notes: normalized,
        };

        setSongs((prev) => [recordedSong, ...prev]);
        handleStartSong(recordedSong, 'demo');
      }
    }
  }, [isRecording, playMode, recordingCount, themeId, handleStartSong]);

  // Local .mid/.midi Import handler
  const handleImportMidiFile = useCallback(
    async (file: File) => {
      setMidiImportError(null);
      try {
        const buffer = await file.arrayBuffer();
        const parsedSong = parseMidiFile(buffer, file.name);
        setSongs((prev) => [parsedSong, ...prev]);
        handleStartSong(parsedSong, 'demo');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'MIDI 文件解析失败';
        setMidiImportError(msg);
      }
    },
    [handleStartSong]
  );

  // Web MIDI Hardware Connection
  const handleUserNoteOnRef = useRef(handleUserNoteOn);
  const handleUserNoteOffRef = useRef(handleUserNoteOff);
  handleUserNoteOnRef.current = handleUserNoteOn;
  handleUserNoteOffRef.current = handleUserNoteOff;

  const handleConnectMidi = useCallback(async () => {
    setMidiError(null);
    const res = await webMidiController.connect({
      onDevicesChange: (devs) => setMidiDevices(devs),
      onNoteOn: (midi, vel) => handleUserNoteOnRef.current(midi, vel),
      onNoteOff: (midi) => handleUserNoteOffRef.current(midi),
      onSustainChange: (active) => setSustain(active),
    });
    if (res.ok) {
      setMidiConnected(true);
    } else {
      setMidiError(res.error ?? '无法连接 MIDI 设备');
    }
  }, []);

  useEffect(() => {
    return () => {
      webMidiController.disconnect();
    };
  }, []);

  // Desktop QWERTY keyboard bindings + Space sustain + Arrow octave shift
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement ||
        document.activeElement instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) setSustain(true);
        return;
      }

      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setQwertyBaseMidi((m) => Math.max(24, m - 12));
        return;
      }

      if (e.code === 'ArrowRight') {
        e.preventDefault();
        setQwertyBaseMidi((m) => Math.min(72, m + 12));
        return;
      }

      if (e.repeat) return;

      const midi = codeToMidi.get(e.code);
      if (midi !== undefined) {
        e.preventDefault();
        pressedKeyboardCodesRef.current.set(e.code, midi);
        handleUserNoteOn(midi, 0.88);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        setSustain(false);
        return;
      }

      const midi = pressedKeyboardCodesRef.current.get(e.code);
      if (midi !== undefined) {
        pressedKeyboardCodesRef.current.delete(e.code);
        handleUserNoteOff(midi);
      }
    };

    const onBlur = () => {
      pressedKeyboardCodesRef.current.forEach((midi) => {
        handleUserNoteOff(midi);
      });
      pressedKeyboardCodesRef.current.clear();
      setSustain(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [codeToMidi, handleUserNoteOn, handleUserNoteOff]);

  const activeSongForStage = playMode === 'demo' || playMode === 'practice' ? currentSong : null;

  return (
    <div
      className="flex flex-col h-dvh w-screen bg-[#030407] text-slate-100 overflow-hidden select-none"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingMidi(true);
      }}
      onDragLeave={() => setIsDraggingMidi(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingMidi(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void handleImportMidiFile(file);
      }}
    >
      {/* Compact Minimal Top Control Bar */}
      <header className="relative z-40 shrink-0 h-12 px-3 sm:px-5 bg-[#06080E]/90 backdrop-blur-md border-b border-white/[0.08] flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Brand + 3-Mode Selector */}
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <span className="hidden md:inline text-sm font-extrabold tracking-tight text-white whitespace-nowrap">
            Embers Piano
          </span>

          <div className="flex items-center bg-white/[0.05] p-0.5 rounded-lg border border-white/[0.08]">
            <button
              onClick={() => handleModeSwitch('demo')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                playMode === 'demo'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              示范
            </button>
            <button
              onClick={() => handleModeSwitch('practice')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                playMode === 'practice'
                  ? 'bg-emerald-400 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              跟弹
            </button>
            <button
              onClick={() => handleModeSwitch('free')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                playMode === 'free'
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              自由
            </button>
          </div>
        </div>

        {/* Zone 2: Minimal Transport / Record */}
        {playMode === 'demo' || playMode === 'practice' ? (
          <div className="flex items-center gap-2 flex-1 max-w-lg min-w-0 justify-center">
            <button
              onClick={handleTogglePlay}
              className="min-h-[34px] min-w-[34px] rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center justify-center transition-colors shrink-0"
              aria-label={isPlaying ? '暂停' : '播放'}
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              )}
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-slate-200 min-w-0 max-w-[140px] sm:max-w-[190px] transition-colors"
              title="切换曲目"
            >
              <Music className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">{currentSong.titleCn}</span>
            </button>

            {playMode === 'practice' && (
              <button
                onClick={() => setWaitMode((w) => !w)}
                className={`px-2 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  waitMode
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
                }`}
              >
                等待
              </button>
            )}

            <div className="hidden md:flex items-center gap-2 flex-1 min-w-[120px]">
              <span className="font-mono-tabular text-[11px] text-slate-400 w-9 text-right shrink-0">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={currentSong.duration}
                step={0.05}
                value={Math.min(currentTime, currentSong.duration)}
                onChange={(e) => handleScrub(parseFloat(e.target.value))}
                className="embers-slider w-full"
                aria-label="演奏进度"
              />
              <span className="font-mono-tabular text-[11px] text-slate-400 w-9 shrink-0">
                {formatTime(currentSong.duration)}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center flex-1 min-w-0">
            <button
              onClick={handleToggleRecording}
              className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                isRecording
                  ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                  : 'bg-white/[0.05] hover:bg-white/10 border-white/10 text-slate-200'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current text-rose-400" />
                  <span>停止并回放</span>
                </>
              ) : (
                <>
                  <Circle className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                  <span>录制</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Zone 3: Color Theme + Settings + Fullscreen */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative">
            <button
              onClick={() => setColorMenuOpen((v) => !v)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/12 border border-white/[0.08] text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
              title="特效颜色主题设置"
            >
              <Palette className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">{VISUAL_THEMES[themeId].name}</span>
              <span className="flex items-center gap-0.5">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: VISUAL_THEMES[themeId].left.fill }}
                />
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: VISUAL_THEMES[themeId].right.fill }}
                />
              </span>
            </button>

            {colorMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setColorMenuOpen(false)}
                />
                <div className="absolute right-0 mt-2 z-50 w-64 rounded-xl bg-[#0B101A]/95 backdrop-blur-md border border-white/15 p-3 shadow-2xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200">特效颜色主题</span>
                    <button
                      onClick={() => setThemeId((cur) => pickRandomThemeId(cur))}
                      className="px-2 py-1 rounded-md bg-white/[0.07] hover:bg-white/14 text-[11px] font-medium text-sky-300 flex items-center gap-1 transition-colors"
                    >
                      <Shuffle className="w-3 h-3" />
                      <span>随机颜色</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(VISUAL_THEMES) as VisualThemeId[]).map((tid) => {
                      const t = VISUAL_THEMES[tid];
                      const active = tid === themeId;
                      return (
                        <button
                          key={tid}
                          onClick={() => {
                            setThemeId(tid);
                            setColorMenuOpen(false);
                          }}
                          className={`px-2.5 py-2 rounded-lg border text-left text-xs font-medium transition-colors flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-white/14 border-sky-400 text-white'
                              : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.08]'
                          }`}
                        >
                          <span className="truncate">{t.name}</span>
                          <span className="flex items-center gap-0.5 shrink-0">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: t.left.fill }}
                            />
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: t.right.fill }}
                            />
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: t.accent.fill }}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            onClick={() => setSettingsOpen(true)}
            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/12 border border-white/[0.08] text-xs font-medium text-slate-100 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">设置</span>
          </button>

          <button
            onClick={() => void toggleFullscreen()}
            className="min-h-[34px] min-w-[34px] rounded-lg bg-white/[0.06] hover:bg-white/12 border border-white/[0.08] text-slate-200 hover:text-white flex items-center justify-center transition-colors shrink-0"
            aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
            title={isFullscreen ? '退出全屏' : '全屏'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-sky-400" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Particle Stage + Horizon */}
      <main className="relative flex-1 min-h-0 flex flex-col">
        <div className="relative flex-1 min-h-0">
          <ParticleStage
            keysByMidi={layout.byMidi}
            whiteKeys={layout.whiteKeys}
            song={activeSongForStage}
            playMode={playMode}
            isPlaying={isPlaying}
            waitMode={waitMode}
            playbackTimeRef={playbackTimeRef}
            tempo={tempo}
            themeId={themeId}
            density={density}
            effects={effects}
            userActiveNotes={userActiveNotes}
            burstTriggerRef={burstTriggerRef}
            practiceHitQueueRef={practiceHitQueueRef}
            onTimeUpdate={setCurrentTime}
            onSongEnd={handleSongEnd}
            onAutoNoteOn={handleAutoNoteOn}
            onAutoNoteOff={handleAutoNoteOff}
            onActiveAutoVisualsChange={setAutoActiveVisuals}
            onPracticeHintsChange={setPracticeHintMidis}
            onPracticeStatsChange={setPracticeStats}
            onJudgment={setLastJudgment}
            onScoreChange={setScore}
          />

          {/* Top-right italic luminous score + combo HUD */}
          <div className="pointer-events-none absolute top-4 right-5 z-20 text-right">
            <div className="font-mono-tabular italic font-extrabold text-xl sm:text-2xl tracking-tight text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.45)]">
              {score}
            </div>
            {playMode === 'practice' && practiceStats.combo > 0 && (
              <div className="font-mono-tabular text-xs font-bold text-amber-300 mt-0.5">
                {practiceStats.combo} COMBO
              </div>
            )}
          </div>

          {/* Floating Practice Judgment Pop */}
          {playMode === 'practice' && lastJudgment && (
            <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-20 text-center">
              <div
                className={`font-mono-tabular italic font-extrabold text-lg sm:text-2xl tracking-wide drop-shadow-[0_0_16px_rgba(0,0,0,0.9)] ${
                  lastJudgment.kind === 'PERFECT'
                    ? 'text-amber-300'
                    : lastJudgment.kind === 'GREAT'
                    ? 'text-sky-300'
                    : lastJudgment.kind === 'GOOD'
                    ? 'text-emerald-300'
                    : 'text-rose-400'
                }`}
              >
                {lastJudgment.kind}
              </div>
            </div>
          )}

          {/* Center-bottom Embers crest directly above the horizon line */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-0.5 rounded bg-[#030407]/55">
            <span className="italic font-extrabold text-xs sm:text-sm tracking-wide text-white/95 drop-shadow-[0_0_8px_rgba(56,189,248,0.8)]">
              {playMode === 'free' ? 'Embers' : `${currentSong.title} · Embers`}
            </span>
          </div>

          {/* Compact Range Octave Shifter when user zooms < 88 keys */}
          {rangePreset.id !== 'full-88' && (
            <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1 bg-[#090D16]/85 backdrop-blur-md border border-white/15 rounded-lg p-0.5">
              <button
                onClick={() => setRangeOffsetSemitones((o) => Math.max(-36, o - 12))}
                disabled={visibleStartMidi <= 24}
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded text-slate-200 hover:bg-white/10 disabled:opacity-30"
                aria-label="向左降低八度"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono-tabular text-[11px] font-semibold text-sky-300 px-1">
                {midiToNoteName(visibleStartMidi)}–{midiToNoteName(visibleEndMidi)}
              </span>
              <button
                onClick={() => setRangeOffsetSemitones((o) => Math.min(36, o + 12))}
                disabled={visibleEndMidi >= 108}
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded text-slate-200 hover:bg-white/10 disabled:opacity-30"
                aria-label="向右升高八度"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Drag-and-Drop MIDI Overlay */}
          {isDraggingMidi && (
            <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-sky-950/55 backdrop-blur-sm border-2 border-dashed border-sky-400">
              <div className="text-center space-y-2 px-6 py-4 rounded-2xl bg-[#070B14]/90 border border-sky-400/50">
                <Upload className="w-8 h-8 text-sky-400 mx-auto" />
                <div className="text-base font-bold text-white">松开即可导入 MIDI 曲谱</div>
                <div className="text-xs text-slate-300">支持任意 .mid / .midi 文件自动粒子演绎</div>
              </div>
            </div>
          )}

          {/* First-visit Launch Overlay */}
          {!hasInteracted && !isPlaying && (
            <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#030407]/60 backdrop-blur-[2px]">
              <div className="w-full max-w-md rounded-2xl bg-[#0B0F18]/92 border border-white/12 p-5 sm:p-6 shadow-2xl text-center space-y-4">
                <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-400 mx-auto">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="space-y-1.5">
                  <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                    Embers 粒子特效钢琴
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    88 全键舞台已就绪 · 支持极光频谱、星空琴弦、跟弹闯关、MIDI 导入录制与多音色切换。
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    onClick={() => handleStartSong(currentSong, 'demo')}
                    className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-[0_0_24px_rgba(56,189,248,0.45)]"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>自动示范: {currentSong.titleCn}</span>
                  </button>
                  <button
                    onClick={() => handleStartSong(currentSong, 'practice')}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 font-semibold text-sm transition-colors"
                  >
                    跟弹挑战
                  </button>
                </div>

                <div className="pt-1 flex flex-wrap items-center justify-center gap-1.5">
                  {songs.slice(1, 5).map((s) => (
                    <button
                      key={s.id}
                      onClick={() => handleStartSong(s, 'demo')}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/12 border border-white/10 text-xs text-slate-300 hover:text-white transition-colors"
                    >
                      {s.titleCn}
                    </button>
                  ))}
                  <button
                    onClick={() => handleModeSwitch('free')}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-xs text-amber-200 transition-colors"
                  >
                    自由弹奏 / 录制
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Realistic 88-Key Piano Keyboard */}
        <div className="relative shrink-0 h-[155px] sm:h-[185px] md:h-[210px] w-full border-t border-sky-400/50">
          <PianoKeyboard
            whiteKeys={layout.whiteKeys}
            blackKeys={layout.blackKeys}
            autoActiveVisuals={autoActiveVisuals}
            userActiveNotes={userActiveNotes}
            practiceHintMidis={playMode === 'practice' ? practiceHintMidis : undefined}
            qwertyLabels={midiToLabel}
            showKeyLabels={showKeyLabels}
            showNoteNames={showNoteNames}
            themeId={themeId}
            onUserNoteOn={handleUserNoteOn}
            onUserNoteOff={handleUserNoteOff}
          />
        </div>
      </main>

      {/* Practice End-of-Song Summary Modal */}
      <PracticeSummaryModal
        stats={practiceStats}
        song={currentSong}
        onReplay={() => handleStartSong(currentSong, 'practice')}
        onOpenLibrary={() => {
          setPracticeStats((prev) => ({ ...prev, finished: false }));
          setSettingsOpen(true);
        }}
        onClose={() => setPracticeStats((prev) => ({ ...prev, finished: false }))}
      />

      {/* Settings & Classical / MIDI Library Drawer */}
      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        songs={songs}
        currentSong={currentSong}
        isPlaying={isPlaying}
        onSelectSong={(s) => handleStartSong(s)}
        onImportMidiFile={(f) => void handleImportMidiFile(f)}
        midiImportError={midiImportError}
        instrument={instrument}
        onInstrumentChange={setInstrument}
        tempo={tempo}
        onTempoChange={setTempo}
        themeId={themeId}
        onThemeChange={setThemeId}
        density={density}
        onDensityChange={setDensity}
        effects={effects}
        onEffectsChange={setEffects}
        rangePreset={rangePreset}
        onRangePresetChange={(preset) => {
          setRangePreset(preset);
          setRangeOffsetSemitones(0);
        }}
        qwertyBaseMidi={qwertyBaseMidi}
        onShiftQwertyBase={(delta) =>
          setQwertyBaseMidi((m) => Math.max(24, Math.min(72, m + delta)))
        }
        showKeyLabels={showKeyLabels}
        onToggleKeyLabels={() => setShowKeyLabels((v) => !v)}
        showNoteNames={showNoteNames}
        onToggleNoteNames={() => setShowNoteNames((v) => !v)}
        sustain={sustain}
        onToggleSustain={() => setSustain((s) => !s)}
        volume={volume}
        onVolumeChange={(v) => {
          setVolume(v);
          if (muted && v > 0) setMuted(false);
        }}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        midiSupported={midiSupported}
        midiConnected={midiConnected}
        midiDevices={midiDevices}
        selectedMidiDeviceId={selectedMidiDeviceId}
        midiError={midiError}
        onConnectMidi={() => void handleConnectMidi()}
        onSelectMidiDevice={(id) => {
          setSelectedMidiDeviceId(id);
          webMidiController.setSelectedDevice(id);
        }}
      />
    </div>
  );
}
