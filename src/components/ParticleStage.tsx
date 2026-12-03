import React, { useEffect, useRef } from 'react';
import type { ClassicalSong, NoteHand } from '../data/classicalSongs';
import type { PianoKeyInfo } from '../data/keyboardLayout';
import type {
  ActiveKeyVisual,
  JudgmentKind,
  ParticleDensityId,
  PlayMode,
  PracticeJudgmentEvent,
  PracticeStats,
  StageEffectsConfig,
  VisualThemeId,
} from '../types/piano';
import { VISUAL_THEMES } from '../types/piano';

interface ParticleStageProps {
  keysByMidi: Map<number, PianoKeyInfo>;
  whiteKeys: PianoKeyInfo[];
  song: ClassicalSong | null;
  playMode: PlayMode;
  isPlaying: boolean;
  waitMode: boolean;
  playbackTimeRef: React.MutableRefObject<number>;
  tempo: number;
  themeId: VisualThemeId;
  density: ParticleDensityId;
  effects: StageEffectsConfig;
  userActiveNotes: Map<number, { startTime: number; velocity: number }>;
  burstTriggerRef: React.MutableRefObject<
    Array<{ midi: number; velocity: number; hand: NoteHand | 'user' }>
  >;
  practiceHitQueueRef: React.MutableRefObject<Array<{ midi: number; velocity: number }>>;
  onTimeUpdate: (time: number) => void;
  onSongEnd: () => void;
  onAutoNoteOn: (midi: number, velocity: number, hand: NoteHand) => void;
  onAutoNoteOff: (midi: number) => void;
  onActiveAutoVisualsChange: (map: Map<number, ActiveKeyVisual>) => void;
  onPracticeHintsChange: (midis: Set<number>) => void;
  onPracticeStatsChange: (stats: PracticeStats) => void;
  onJudgment: (ev: PracticeJudgmentEvent) => void;
  onScoreChange: (score: number) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  colorKey: 'left' | 'right' | 'accent' | 'user' | 'horizon';
  kind: 'spark' | 'glow' | 'ash' | 'horizonWisp';
  seed: number;
  flickerSpeed: number;
}

interface ImpactFlare {
  x: number;
  width: number;
  life: number;
  maxLife: number;
  colorKey: 'left' | 'right' | 'accent' | 'user';
}

interface ShockwaveRing {
  x: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  colorKey: 'left' | 'right' | 'accent' | 'user';
}

interface StarMote {
  xNorm: number;
  yNorm: number;
  size: number;
  speed: number;
  phase: number;
  alpha: number;
}

interface ManualRibbon {
  midi: number;
  x: number;
  width: number;
  bottomY: number;
  topY: number;
  released: boolean;
  alpha: number;
  colorKey: 'user';
}

const DENSITY_MULTIPLIER: Record<ParticleDensityId, number> = {
  standard: 0.65,
  max: 1.25,
  inferno: 2.0,
};

const MAX_PARTICLES_MAP: Record<ParticleDensityId, number> = {
  standard: 900,
  max: 1800,
  inferno: 3000,
};

function createStarField(count: number): StarMote[] {
  const stars: StarMote[] = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      xNorm: Math.random(),
      yNorm: Math.random() * 0.85,
      size: 0.6 + Math.random() * 1.5,
      speed: 0.004 + Math.random() * 0.012,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.18 + Math.random() * 0.55,
    });
  }
  return stars;
}

export const ParticleStage: React.FC<ParticleStageProps> = ({
  keysByMidi,
  whiteKeys,
  song,
  playMode,
  isPlaying,
  waitMode,
  playbackTimeRef,
  tempo,
  themeId,
  density,
  effects,
  userActiveNotes,
  burstTriggerRef,
  practiceHitQueueRef,
  onTimeUpdate,
  onSongEnd,
  onAutoNoteOn,
  onAutoNoteOff,
  onActiveAutoVisualsChange,
  onPracticeHintsChange,
  onPracticeStatsChange,
  onJudgment,
  onScoreChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    keysByMidi,
    whiteKeys,
    song,
    playMode,
    isPlaying,
    waitMode,
    tempo,
    themeId,
    density,
    effects,
    userActiveNotes,
    onTimeUpdate,
    onSongEnd,
    onAutoNoteOn,
    onAutoNoteOff,
    onActiveAutoVisualsChange,
    onPracticeHintsChange,
    onPracticeStatsChange,
    onJudgment,
    onScoreChange,
  });

  propsRef.current = {
    keysByMidi,
    whiteKeys,
    song,
    playMode,
    isPlaying,
    waitMode,
    tempo,
    themeId,
    density,
    effects,
    userActiveNotes,
    onTimeUpdate,
    onSongEnd,
    onAutoNoteOn,
    onAutoNoteOff,
    onActiveAutoVisualsChange,
    onPracticeHintsChange,
    onPracticeStatsChange,
    onJudgment,
    onScoreChange,
  };

  const particlesRef = useRef<Particle[]>([]);
  const flaresRef = useRef<ImpactFlare[]>([]);
  const shockwavesRef = useRef<ShockwaveRing[]>([]);
  const starsRef = useRef<StarMote[]>(createStarField(95));
  const ribbonsRef = useRef<Map<number, ManualRibbon[]>>(new Map());
  const stringVibrationRef = useRef<Map<number, number>>(new Map()); // midi -> energy 0..1

  const activeSongNotesRef = useRef<Set<number>>(new Set());
  const firedSongNotesRef = useRef<Set<number>>(new Set());
  const practiceHitIdsRef = useRef<Set<number>>(new Set());
  const practiceMissedIdsRef = useRef<Set<number>>(new Set());
  const practiceStatsRef = useRef<PracticeStats>({
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfect: 0,
    great: 0,
    good: 0,
    miss: 0,
    totalNotes: 0,
    finished: false,
  });

  const scoreRef = useRef<number>(0);
  const lastSongSignatureRef = useRef<string>('');
  const prevTimeRef = useRef<number>(0);
  const judgmentIdRef = useRef<number>(1);
  const spriteCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());

  const getGlowSprite = (colorKey: string, hexColor: string): HTMLCanvasElement => {
    const cacheKey = `${colorKey}:${hexColor}`;
    const cached = spriteCacheRef.current.get(cacheKey);
    if (cached) return cached;

    const size = 64;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    if (octx) {
      const grad = octx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.18, hexColor);
      grad.addColorStop(0.45, hexColor + '66');
      grad.addColorStop(1, hexColor + '00');
      octx.fillStyle = grad;
      octx.fillRect(0, 0, size, size);
    }
    spriteCacheRef.current.set(cacheKey, off);
    return off;
  };

  // Reset tracking when song or playMode changes
  useEffect(() => {
    const sig = `${song?.id ?? 'none'}:${playMode}`;
    if (sig !== lastSongSignatureRef.current) {
      lastSongSignatureRef.current = sig;
      activeSongNotesRef.current.clear();
      firedSongNotesRef.current.clear();
      practiceHitIdsRef.current.clear();
      practiceMissedIdsRef.current.clear();
      scoreRef.current = 0;
      onScoreChange(0);
      prevTimeRef.current = playbackTimeRef.current;

      const freshStats: PracticeStats = {
        score: 0,
        combo: 0,
        maxCombo: 0,
        perfect: 0,
        great: 0,
        good: 0,
        miss: 0,
        totalNotes: song?.notes.length ?? 0,
        finished: false,
      };
      practiceStatsRef.current = freshStats;
      onPracticeStatsChange(freshStats);
      onPracticeHintsChange(new Set());
    }
  }, [song?.id, song?.notes.length, playMode, playbackTimeRef, onScoreChange, onPracticeStatsChange, onPracticeHintsChange]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let width = container.clientWidth;
    let height = container.clientHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const updateSize = () => {
      if (!container || !canvas) return;
      width = Math.max(1, container.clientWidth);
      height = Math.max(1, container.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    let rafId = 0;
    let lastFrameMs = performance.now();
    let lastUiTimeSyncMs = 0;
    let lastAutoKeySignature = '';
    let lastHintSignature = '';

    const spawnBurst = (
      xCenter: number,
      keyWidth: number,
      horizonY: number,
      colorKey: Particle['colorKey'],
      countFactor: number,
      velocity: number,
      allowShockwave: boolean
    ) => {
      const { density: dens } = propsRef.current;
      const mult = DENSITY_MULTIPLIER[dens] * countFactor;
      const maxParticles = MAX_PARTICLES_MAP[dens];
      const pool = particlesRef.current;

      const sparkCount = Math.round((8 + velocity * 10) * mult);
      for (let i = 0; i < sparkCount; i++) {
        if (pool.length >= maxParticles) break;
        const spread = (Math.random() - 0.5) * Math.max(16, keyWidth * 1.4);
        pool.push({
          x: xCenter + spread * 0.55,
          y: horizonY - Math.random() * 4,
          vx: (Math.random() - 0.5) * (42 + velocity * 46),
          vy: -(75 + Math.random() * (145 + velocity * 90)),
          size: 1.2 + Math.random() * 2.5,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.95,
          colorKey,
          kind: 'spark',
          seed: Math.random() * 100,
          flickerSpeed: 10 + Math.random() * 18,
        });
      }

      const glowCount = Math.max(2, Math.round(4 * mult));
      for (let i = 0; i < glowCount; i++) {
        if (pool.length >= maxParticles) break;
        pool.push({
          x: xCenter + (Math.random() - 0.5) * keyWidth * 0.8,
          y: horizonY - Math.random() * 10,
          vx: (Math.random() - 0.5) * 26,
          vy: -(38 + Math.random() * 75),
          size: 14 + Math.random() * 26,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.55,
          colorKey,
          kind: 'glow',
          seed: Math.random() * 100,
          flickerSpeed: 6 + Math.random() * 6,
        });
      }

      flaresRef.current.push({
        x: xCenter,
        width: Math.max(26, keyWidth * 2.8),
        life: 0,
        maxLife: 0.34,
        colorKey: colorKey === 'horizon' ? 'accent' : colorKey,
      });

      if (allowShockwave) {
        shockwavesRef.current.push({
          x: xCenter,
          maxRadius: Math.max(38, keyWidth * 2.4 + velocity * 34),
          life: 0,
          maxLife: 0.52,
          colorKey: colorKey === 'horizon' ? 'accent' : colorKey,
        });
      }
    };

    const spawnContinuousEmbers = (
      xCenter: number,
      keyWidth: number,
      horizonY: number,
      colorKey: Particle['colorKey'],
      dt: number
    ) => {
      const { density: dens } = propsRef.current;
      const mult = DENSITY_MULTIPLIER[dens];
      const maxParticles = MAX_PARTICLES_MAP[dens];
      const pool = particlesRef.current;

      const rate = 48 * mult * dt;
      const whole = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);

      for (let i = 0; i < whole; i++) {
        if (pool.length >= maxParticles) break;
        const isAsh = Math.random() < 0.28;
        pool.push({
          x: xCenter + (Math.random() - 0.5) * Math.max(10, keyWidth * 0.95),
          y: horizonY - Math.random() * 5,
          vx: (Math.random() - 0.5) * 34,
          vy: -(48 + Math.random() * 120),
          size: isAsh ? 1.8 + Math.random() * 2.6 : 1.0 + Math.random() * 2.1,
          life: 0,
          maxLife: isAsh ? 0.9 + Math.random() * 1.1 : 0.45 + Math.random() * 0.85,
          colorKey,
          kind: isAsh ? 'ash' : 'spark',
          seed: Math.random() * 100,
          flickerSpeed: 9 + Math.random() * 18,
        });
      }

      if (Math.random() < 14 * mult * dt && pool.length < maxParticles) {
        pool.push({
          x: xCenter + (Math.random() - 0.5) * keyWidth * 0.7,
          y: horizonY - 4,
          vx: (Math.random() - 0.5) * 18,
          vy: -(32 + Math.random() * 55),
          size: 16 + Math.random() * 24,
          life: 0,
          maxLife: 0.4 + Math.random() * 0.5,
          colorKey,
          kind: 'glow',
          seed: Math.random() * 100,
          flickerSpeed: 5 + Math.random() * 5,
        });
      }
    };

    const recordJudgment = (kind: JudgmentKind) => {
      const stats = practiceStatsRef.current;
      if (kind === 'PERFECT') {
        stats.perfect++;
        stats.combo++;
        stats.score += 100 + stats.combo * 5;
      } else if (kind === 'GREAT') {
        stats.great++;
        stats.combo++;
        stats.score += 70 + stats.combo * 3;
      } else if (kind === 'GOOD') {
        stats.good++;
        stats.combo++;
        stats.score += 40 + stats.combo * 2;
      } else {
        stats.miss++;
        stats.combo = 0;
      }
      if (stats.combo > stats.maxCombo) {
        stats.maxCombo = stats.combo;
      }
      scoreRef.current = stats.score;
      onScoreChange(stats.score);
      onPracticeStatsChange({ ...stats });
      onJudgment({
        id: judgmentIdRef.current++,
        kind,
        combo: stats.combo,
        timestamp: performance.now(),
      });
    };

    const renderFrame = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      const {
        keysByMidi: keyMap,
        whiteKeys: whites,
        song: activeSong,
        playMode: mode,
        isPlaying: playing,
        waitMode: isWaitMode,
        tempo: speed,
        themeId: curThemeId,
        density: curDensity,
        effects: fx,
        userActiveNotes: userNotes,
        onTimeUpdate: emitTime,
        onSongEnd: emitSongEnd,
        onAutoNoteOn: emitNoteOn,
        onAutoNoteOff: emitNoteOff,
        onActiveAutoVisualsChange: emitAutoVisuals,
        onPracticeHintsChange: emitHints,
        onPracticeStatsChange: emitPracticeStats,
        onScoreChange: emitScore,
      } = propsRef.current;

      const palette = VISUAL_THEMES[curThemeId];
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const horizonY = height - 4;
      const lookaheadSec = 2.65;

      let currentTime = playbackTimeRef.current;
      const prevTime = prevTimeRef.current;

      // Handle rewind / timeline scrub
      if (Math.abs(currentTime - prevTime) > 0.25) {
        activeSongNotesRef.current.forEach((noteId) => {
          const n = activeSong?.notes.find((item) => item.id === noteId);
          if (n) emitNoteOff(n.midi);
        });
        activeSongNotesRef.current.clear();
        firedSongNotesRef.current.clear();

        if (currentTime < 0.15) {
          practiceHitIdsRef.current.clear();
          practiceMissedIdsRef.current.clear();
          const resetStats: PracticeStats = {
            score: 0,
            combo: 0,
            maxCombo: 0,
            perfect: 0,
            great: 0,
            good: 0,
            miss: 0,
            totalNotes: activeSong?.notes.length ?? 0,
            finished: false,
          };
          practiceStatsRef.current = resetStats;
          emitPracticeStats(resetStats);
        }

        if (activeSong && mode === 'demo') {
          let counted = 0;
          for (const n of activeSong.notes) {
            if (n.time <= currentTime) {
              firedSongNotesRef.current.add(n.id);
              counted += 12;
            }
          }
          scoreRef.current = counted;
          emitScore(counted);
        }
      }

      // Process user hits in Practice mode
      const hintMidis = new Set<number>();
      let blockedByWaitMode = false;

      if (mode === 'practice' && activeSong && playing) {
        const hits = practiceHitQueueRef.current.splice(0, practiceHitQueueRef.current.length);
        for (const hit of hits) {
          let bestNoteId: number | null = null;
          let bestAbsDelta = Infinity;

          for (const n of activeSong.notes) {
            if (practiceHitIdsRef.current.has(n.id) || practiceMissedIdsRef.current.has(n.id)) {
              continue;
            }
            const delta = Math.abs(n.time - currentTime);
            const windowLimit = isWaitMode ? 0.34 : 0.25;
            if (n.midi === hit.midi && delta <= windowLimit && delta < bestAbsDelta) {
              bestAbsDelta = delta;
              bestNoteId = n.id;
            }
            if (n.time > currentTime + 0.36) break;
          }

          if (bestNoteId !== null) {
            practiceHitIdsRef.current.add(bestNoteId);
            const kind: JudgmentKind =
              bestAbsDelta <= 0.085 ? 'PERFECT' : bestAbsDelta <= 0.165 ? 'GREAT' : 'GOOD';
            recordJudgment(kind);

            const keyInfo = keyMap.get(hit.midi);
            if (keyInfo) {
              const kx = (keyInfo.xNorm + keyInfo.widthNorm * 0.5) * width;
              const kw = keyInfo.widthNorm * width;
              spawnBurst(kx, kw, horizonY, 'accent', 1.45, hit.velocity, fx.shockwaves);
            }
          }
        }

        // Wait Mode check & Miss sweep
        for (const n of activeSong.notes) {
          if (practiceHitIdsRef.current.has(n.id) || practiceMissedIdsRef.current.has(n.id)) {
            continue;
          }

          if (isWaitMode) {
            // If note reached horizon (within 15ms), pause time and highlight target keys
            if (n.time <= currentTime + 0.015) {
              blockedByWaitMode = true;
              currentTime = Math.min(currentTime, n.time);
              playbackTimeRef.current = currentTime;
              hintMidis.add(n.midi);
            } else if (n.time <= currentTime + 0.35) {
              hintMidis.add(n.midi);
            } else {
              break;
            }
          } else {
            // Normal rhythm flow: upcoming hints & miss sweep
            if (currentTime - n.time > 0.24) {
              practiceMissedIdsRef.current.add(n.id);
              recordJudgment('MISS');
            } else if (n.time >= currentTime - 0.1 && n.time <= currentTime + 0.32) {
              hintMidis.add(n.midi);
            } else if (n.time > currentTime + 0.35) {
              break;
            }
          }
        }
      } else {
        practiceHitQueueRef.current.length = 0;
      }

      // Sync practice hint MIDI set to keyboard
      const hintSig = Array.from(hintMidis).sort((a, b) => a - b).join(',');
      if (hintSig !== lastHintSignature) {
        lastHintSignature = hintSig;
        emitHints(hintMidis);
      }

      // Advance playback clock
      if (playing && activeSong && !blockedByWaitMode) {
        currentTime += dt * speed;
        playbackTimeRef.current = currentTime;

        if (nowMs - lastUiTimeSyncMs > 60) {
          lastUiTimeSyncMs = nowMs;
          emitTime(currentTime);
        }

        if (currentTime >= activeSong.duration) {
          emitTime(activeSong.duration);
          if (mode === 'practice') {
            practiceStatsRef.current.finished = true;
            emitPracticeStats({ ...practiceStatsRef.current });
          }
          emitSongEnd();
        }
      } else if (blockedByWaitMode && nowMs - lastUiTimeSyncMs > 80) {
        lastUiTimeSyncMs = nowMs;
        emitTime(currentTime);
      }
      prevTimeRef.current = currentTime;

      // Consume manual burst triggers
      if (burstTriggerRef.current.length > 0) {
        const bursts = burstTriggerRef.current.splice(0, burstTriggerRef.current.length);
        for (const b of bursts) {
          stringVibrationRef.current.set(b.midi, 1.0);
          const info = keyMap.get(b.midi);
          if (info) {
            const kx = (info.xNorm + info.widthNorm * 0.5) * width;
            const kw = info.widthNorm * width;
            spawnBurst(kx, kw, horizonY, b.hand, 1.35, b.velocity, fx.shockwaves);
            if (mode !== 'practice') {
              scoreRef.current += 10;
              emitScore(scoreRef.current);
            }
          }
        }
      }

      // Begin rendering stage
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#030407';
      ctx.fillRect(0, 0, width, height);

      // Decay string vibration energy
      stringVibrationRef.current.forEach((val, midi) => {
        const nextVal = val - dt * 1.4;
        if (nextVal <= 0.01) stringVibrationRef.current.delete(midi);
        else stringVibrationRef.current.set(midi, nextVal);
      });

      // LAYER 1: Starry Sky Motes & Harp String Curtain
      if (fx.starryStrings) {
        const stars = starsRef.current;
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          s.yNorm -= s.speed * dt;
          if (s.yNorm < 0) {
            s.yNorm = 0.88;
            s.xNorm = Math.random();
          }
          const twinkle = 0.45 + 0.55 * Math.sin(nowMs * 0.002 + s.phase);
          ctx.fillStyle = `rgba(210, 232, 255, ${(s.alpha * twinkle).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.xNorm * width, s.yNorm * horizonY, s.size, 0, Math.PI * 2);
          ctx.fill();
        }

        // 88-key vertical luminous harp strings
        keyMap.forEach((k) => {
          const gx = (k.xNorm + k.widthNorm * 0.5) * width;
          const vib = stringVibrationRef.current.get(k.midi) ?? 0;

          if (vib > 0.02) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const strGrad = ctx.createLinearGradient(gx, horizonY, gx, 0);
            strGrad.addColorStop(0, palette.horizonCore);
            strGrad.addColorStop(0.55, palette.horizonPrimary + '66');
            strGrad.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.strokeStyle = strGrad;
            ctx.lineWidth = 1.2 + vib * 1.4;
            ctx.beginPath();
            const segs = 14;
            for (let s = 0; s <= segs; s++) {
              const frac = s / segs;
              const sy = horizonY * (1 - frac);
              const amp = Math.sin(frac * Math.PI) * vib * 3.4 * Math.sin(nowMs * 0.055 + k.midi);
              if (s === 0) ctx.moveTo(gx + amp, sy);
              else ctx.lineTo(gx + amp, sy);
            }
            ctx.stroke();
            ctx.restore();
          } else if (!k.isBlack && (k.pitchClass === 0 || k.pitchClass === 5)) {
            ctx.strokeStyle =
              k.pitchClass === 0 ? 'rgba(255, 255, 255, 0.055)' : 'rgba(255, 255, 255, 0.022)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(k.xNorm * width, 0);
            ctx.lineTo(k.xNorm * width, horizonY);
            ctx.stroke();
          }
        });
      } else {
        // Minimal octave guide lines when starryStrings disabled
        ctx.lineWidth = 1;
        for (const wk of whites) {
          if (wk.pitchClass === 0 || wk.pitchClass === 5) {
            const gx = wk.xNorm * width;
            ctx.strokeStyle =
              wk.pitchClass === 0 ? 'rgba(255, 255, 255, 0.055)' : 'rgba(255, 255, 255, 0.024)';
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, horizonY);
            ctx.stroke();
          }
        }
      }

      // Practice Hit-Zone Band right above horizon
      if (mode === 'practice' && activeSong) {
        const bandH = 14;
        const bandGrad = ctx.createLinearGradient(0, horizonY - bandH, 0, horizonY);
        bandGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
        bandGrad.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
        ctx.fillStyle = bandGrad;
        ctx.fillRect(0, horizonY - bandH, width, bandH);
      }

      // Track active auto-played key visuals
      const currentAutoVisuals = new Map<number, ActiveKeyVisual>();

      // LAYER 3: Falling Notes for Demo & Practice Modes
      if (activeSong) {
        const notes = activeSong.notes;
        for (let i = 0; i < notes.length; i++) {
          const note = notes[i];
          const noteStart = note.time;
          const noteEnd = note.time + note.duration;

          if (noteEnd < currentTime - 0.05) {
            if (activeSongNotesRef.current.has(note.id)) {
              activeSongNotesRef.current.delete(note.id);
              emitNoteOff(note.midi);
            }
            continue;
          }
          if (noteStart > currentTime + lookaheadSec) {
            break;
          }

          const isSounding =
            mode === 'demo' && playing && currentTime >= noteStart && currentTime <= noteEnd;
          const keyInfo = keyMap.get(note.midi);

          if (isSounding && !activeSongNotesRef.current.has(note.id)) {
            activeSongNotesRef.current.add(note.id);
            emitNoteOn(note.midi, note.velocity, note.hand);
            stringVibrationRef.current.set(note.midi, Math.max(0.7, note.velocity));

            if (!firedSongNotesRef.current.has(note.id)) {
              firedSongNotesRef.current.add(note.id);
              scoreRef.current += 13;
              emitScore(scoreRef.current);
              if (keyInfo) {
                const kx = (keyInfo.xNorm + keyInfo.widthNorm * 0.5) * width;
                const kw = keyInfo.widthNorm * width;
                spawnBurst(kx, kw, horizonY, note.hand, 1.0, note.velocity, fx.shockwaves);
              }
            }
          }

          if (!keyInfo) continue;

          // In Practice mode, hide notes already successfully hit after they pass horizon
          const isHitInPractice = mode === 'practice' && practiceHitIdsRef.current.has(note.id);
          if (isHitInPractice && currentTime > noteStart) continue;

          const x = keyInfo.xNorm * width;
          const w = Math.max(4, keyInfo.widthNorm * width);
          const pad = Math.min(2.5, w * 0.09);
          const barX = x + pad;
          const barW = Math.max(3, w - pad * 2);

          const rawBottomY = horizonY - ((noteStart - currentTime) / lookaheadSec) * horizonY;
          const rawTopY = horizonY - ((noteEnd - currentTime) / lookaheadSec) * horizonY;
          const clampedBottomY = Math.min(horizonY, rawBottomY);
          const clampedTopY = Math.max(-20, rawTopY);
          const barH = clampedBottomY - clampedTopY;

          const style = palette[note.hand];

          if (barH > 1) {
            const radius = Math.min(5, barW * 0.35, barH * 0.35);

            ctx.save();
            ctx.globalAlpha = isHitInPractice ? 0.35 : 1;
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = style.glow + '30';
            ctx.beginPath();
            ctx.roundRect(barX - 2, clampedTopY - 2, barW + 4, barH + 4, radius + 2);
            ctx.fill();
            ctx.restore();

            ctx.save();
            ctx.globalAlpha = isHitInPractice ? 0.35 : 1;
            const grad = ctx.createLinearGradient(barX, clampedTopY, barX + barW, clampedBottomY);
            grad.addColorStop(0, style.fill);
            grad.addColorStop(0.5, style.core);
            grad.addColorStop(1, style.fill);

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(barX, clampedTopY, barW, barH, radius);
            ctx.fill();

            ctx.save();
            ctx.clip();
            const shimmerY = clampedTopY + ((Math.sin(nowMs * 0.004 + note.id) + 1) * 0.5) * barH;
            const innerGlow = ctx.createRadialGradient(
              barX + barW * 0.5,
              shimmerY,
              1,
              barX + barW * 0.5,
              shimmerY,
              Math.max(barW * 1.4, 18)
            );
            innerGlow.addColorStop(0, 'rgba(255,255,255,0.45)');
            innerGlow.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = innerGlow;
            ctx.fillRect(barX, clampedTopY, barW, barH);
            ctx.restore();

            ctx.strokeStyle = style.rim;
            ctx.lineWidth = isSounding ? 1.8 : 1.15;
            ctx.beginPath();
            ctx.roundRect(barX, clampedTopY, barW, barH, radius);
            ctx.stroke();
            ctx.restore();
          }

          if (isSounding) {
            spawnContinuousEmbers(x + w * 0.5, w, horizonY, note.hand, dt);
            currentAutoVisuals.set(note.midi, {
              color: style.fill,
              glowColor: style.glow,
              rimColor: style.rim,
              intensity: note.velocity,
              hand: note.hand,
            });
          }
        }
      } else if (activeSongNotesRef.current.size > 0) {
        activeSongNotesRef.current.clear();
      }

      const sigParts: string[] = [];
      currentAutoVisuals.forEach((v, m) => sigParts.push(`${m}:${v.hand}`));
      const nextSig = sigParts.sort().join(',');
      if (nextSig !== lastAutoKeySignature) {
        lastAutoKeySignature = nextSig;
        emitAutoVisuals(currentAutoVisuals);
      }

      // User-played rising ribbons & continuous embers
      const ribbons = ribbonsRef.current;
      userNotes.forEach((_, midi) => {
        const keyInfo = keyMap.get(midi);
        if (!keyInfo) return;
        const x = keyInfo.xNorm * width;
        const w = Math.max(4, keyInfo.widthNorm * width);

        stringVibrationRef.current.set(midi, Math.max(stringVibrationRef.current.get(midi) ?? 0, 0.75));
        spawnContinuousEmbers(x + w * 0.5, w, horizonY, 'user', dt);

        const list = ribbons.get(midi) ?? [];
        const activeRibbon = list[list.length - 1];
        if (!activeRibbon || activeRibbon.released) {
          list.push({
            midi,
            x: x + Math.min(2.5, w * 0.09),
            width: Math.max(3, w - Math.min(5, w * 0.18)),
            bottomY: horizonY,
            topY: horizonY - 8,
            released: false,
            alpha: 1,
            colorKey: 'user',
          });
          ribbons.set(midi, list);
        }
      });

      const riseSpeed = horizonY / lookaheadSec;
      ribbons.forEach((list, midi) => {
        const isHeld = userNotes.has(midi);
        for (let i = list.length - 1; i >= 0; i--) {
          const rb = list[i];
          if (i === list.length - 1 && isHeld && !rb.released) {
            rb.topY -= riseSpeed * dt;
            rb.bottomY = horizonY;
          } else {
            rb.released = true;
            rb.topY -= riseSpeed * dt;
            rb.bottomY -= riseSpeed * dt;
            if (rb.bottomY < 80) {
              rb.alpha -= dt * 1.4;
            }
          }

          if (rb.alpha <= 0 || rb.bottomY < -20) {
            list.splice(i, 1);
            continue;
          }

          const style = palette.user;
          const rH = Math.max(4, rb.bottomY - rb.topY);
          const radius = Math.min(5, rb.width * 0.35, rH * 0.35);

          ctx.save();
          ctx.globalAlpha = Math.max(0, rb.alpha);
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = style.glow + '35';
          ctx.beginPath();
          ctx.roundRect(rb.x - 2, rb.topY - 2, rb.width + 4, rH + 4, radius + 2);
          ctx.fill();

          ctx.globalCompositeOperation = 'source-over';
          const grad = ctx.createLinearGradient(rb.x, rb.topY, rb.x, rb.bottomY);
          grad.addColorStop(0, style.fill);
          grad.addColorStop(0.5, style.core);
          grad.addColorStop(1, style.fill);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(rb.x, rb.topY, rb.width, rH, radius);
          ctx.fill();

          ctx.strokeStyle = style.rim;
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        }
        if (list.length === 0) {
          ribbons.delete(midi);
        }
      });

      // Ambient horizon flame wisps
      const maxParticles = MAX_PARTICLES_MAP[curDensity];
      const ambientRate = 36 * DENSITY_MULTIPLIER[curDensity] * dt;
      const ambientCount = Math.floor(ambientRate) + (Math.random() < ambientRate % 1 ? 1 : 0);
      for (let i = 0; i < ambientCount; i++) {
        if (particlesRef.current.length >= maxParticles) break;
        particlesRef.current.push({
          x: Math.random() * width,
          y: horizonY - Math.random() * 2,
          vx: (Math.random() - 0.5) * 28,
          vy: -(18 + Math.random() * 34),
          size: 1.0 + Math.random() * 1.8,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.45,
          colorKey: 'horizon',
          kind: 'horizonWisp',
          seed: Math.random() * 100,
          flickerSpeed: 10 + Math.random() * 10,
        });
      }

      // LAYER 4: Ember Particles + Shockwave Rings + Mirror Reflection + Horizon Fireline
      const pool = particlesRef.current;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = pool.length - 1; i >= 0; i--) {
        const p = pool[i];
        p.life += dt;
        if (p.life >= p.maxLife || p.y < -40) {
          pool[i] = pool[pool.length - 1];
          pool.pop();
          continue;
        }

        const t = p.life / p.maxLife;
        const swirl = Math.sin(p.life * 6.5 + p.seed) * 24 + Math.cos(p.y * 0.03 + p.seed) * 14;
        p.x += (p.vx + swirl) * dt;
        p.y += p.vy * dt;
        p.vy -= 18 * dt;
        p.vx *= 0.985;

        const fade = t < 0.15 ? t / 0.15 : Math.pow(1 - (t - 0.15) / 0.85, 1.35);
        const flicker = 0.65 + 0.35 * Math.sin(p.life * p.flickerSpeed + p.seed);
        const alpha = Math.max(0, Math.min(1, fade * flicker));

        let hex = palette.accent.fill;
        if (p.colorKey === 'horizon') hex = palette.horizonPrimary;
        else if (p.colorKey === 'left') hex = palette.left.fill;
        else if (p.colorKey === 'right') hex = palette.right.fill;
        else if (p.colorKey === 'user') hex = palette.user.fill;

        if (p.kind === 'glow') {
          const sprite = getGlowSprite(p.colorKey, hex);
          const drawSize = p.size * (0.9 + t * 0.6);
          ctx.globalAlpha = alpha * 0.38;
          ctx.drawImage(sprite, p.x - drawSize * 0.5, p.y - drawSize * 0.5, drawSize, drawSize);
        } else if (p.kind === 'ash') {
          ctx.globalAlpha = alpha * 0.62;
          ctx.fillStyle = hex;
          ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size * 1.3);
        } else {
          const sprite = getGlowSprite(p.colorKey, hex);
          const haloSize = p.size * 5.2;
          ctx.globalAlpha = alpha * 0.72;
          ctx.drawImage(sprite, p.x - haloSize * 0.5, p.y - haloSize * 0.5, haloSize, haloSize);

          ctx.globalAlpha = alpha;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Perspective Shockwave Rings along the horizon plane
      const rings = shockwavesRef.current;
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life += dt;
        if (r.life >= r.maxLife) {
          rings[i] = rings[rings.length - 1];
          rings.pop();
          continue;
        }
        const p = r.life / r.maxLife;
        const ease = 1 - Math.pow(1 - p, 2.2);
        const rx = 8 + ease * r.maxRadius;
        const ry = rx * 0.24;
        const alpha = Math.pow(1 - p, 1.5) * 0.85;
        const style = palette[r.colorKey];

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = style.rim;
        ctx.lineWidth = 2.0 * (1 - p) + 0.6;
        ctx.beginPath();
        ctx.ellipse(r.x, horizonY - 2, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Blazing Electric-Blue Horizon Flame Line
      const horizonGrad = ctx.createLinearGradient(0, horizonY - 26, 0, horizonY + 4);
      horizonGrad.addColorStop(0, 'rgba(26, 140, 255, 0)');
      horizonGrad.addColorStop(0.55, palette.horizonPrimary + '45');
      horizonGrad.addColorStop(0.88, palette.horizonPrimary + 'CC');
      horizonGrad.addColorStop(1, palette.horizonCore);

      ctx.globalAlpha = 1;
      ctx.fillStyle = horizonGrad;
      ctx.fillRect(0, horizonY - 26, width, 30);

      ctx.strokeStyle = palette.horizonCore;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const step = Math.max(12, Math.floor(width / 80));
      for (let hx = 0; hx <= width; hx += step) {
        const wave =
          Math.sin(hx * 0.035 + nowMs * 0.008) * 1.4 +
          Math.cos(hx * 0.08 - nowMs * 0.011) * 0.9;
        if (hx === 0) ctx.moveTo(hx, horizonY - 1 + wave);
        else ctx.lineTo(hx, horizonY - 1 + wave);
      }
      ctx.stroke();

      // Impact flares on key hits
      const flares = flaresRef.current;
      for (let i = flares.length - 1; i >= 0; i--) {
        const f = flares[i];
        f.life += dt;
        if (f.life >= f.maxLife) {
          flares[i] = flares[flares.length - 1];
          flares.pop();
          continue;
        }
        const ft = 1 - f.life / f.maxLife;
        const hex = palette[f.colorKey].glow;
        const sprite = getGlowSprite(f.colorKey, hex);
        ctx.globalAlpha = ft * 0.95;
        const fw = f.width * (1 + (1 - ft) * 0.4);
        const fh = 42 * ft + 18;
        ctx.drawImage(sprite, f.x - fw * 0.5, horizonY - fh * 0.55, fw, fh);
      }

      // Sustained glow pools for active keys
      currentAutoVisuals.forEach((vis, midi) => {
        const k = keyMap.get(midi);
        if (!k) return;
        const kx = (k.xNorm + k.widthNorm * 0.5) * width;
        const kw = Math.max(24, k.widthNorm * width * 2.6);
        const sprite = getGlowSprite(vis.hand, vis.glowColor);
        ctx.globalAlpha = 0.72;
        ctx.drawImage(sprite, kx - kw * 0.5, horizonY - 26, kw, 44);
      });

      userNotes.forEach((_, midi) => {
        const k = keyMap.get(midi);
        if (!k) return;
        const kx = (k.xNorm + k.widthNorm * 0.5) * width;
        const kw = Math.max(26, k.widthNorm * width * 2.8);
        const sprite = getGlowSprite('user', palette.user.glow);
        ctx.globalAlpha = 0.85;
        ctx.drawImage(sprite, kx - kw * 0.5, horizonY - 28, kw, 48);
      });

      ctx.restore();
      ctx.restore();

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [playbackTimeRef, burstTriggerRef, practiceHitQueueRef]);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-[#030407]">
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
