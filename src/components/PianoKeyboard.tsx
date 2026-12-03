import React, { useRef } from 'react';
import type { PianoKeyInfo } from '../data/keyboardLayout';
import type { ActiveKeyVisual, VisualThemeId } from '../types/piano';
import { VISUAL_THEMES } from '../types/piano';

interface PianoKeyboardProps {
  whiteKeys: PianoKeyInfo[];
  blackKeys: PianoKeyInfo[];
  autoActiveVisuals: Map<number, ActiveKeyVisual>;
  userActiveNotes: Map<number, { startTime: number; velocity: number }>;
  practiceHintMidis?: Set<number>;
  qwertyLabels: Map<number, string>;
  showKeyLabels: boolean;
  showNoteNames: boolean;
  themeId: VisualThemeId;
  onUserNoteOn: (midi: number, velocity?: number) => void;
  onUserNoteOff: (midi: number) => void;
}

export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({
  whiteKeys,
  blackKeys,
  autoActiveVisuals,
  userActiveNotes,
  practiceHintMidis,
  qwertyLabels,
  showKeyLabels,
  showNoteNames,
  themeId,
  onUserNoteOn,
  onUserNoteOff,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerMapRef = useRef<Map<number, number>>(new Map());
  const palette = VISUAL_THEMES[themeId];

  const hitTestMidi = (clientX: number, clientY: number): number | null => {
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;

    if (relX < 0 || relX > 1 || relY < 0 || relY > 1) {
      return null;
    }

    // Black keys occupy upper ~62% of keyboard height and sit above white keys
    if (relY <= 0.63) {
      for (let i = 0; i < blackKeys.length; i++) {
        const bk = blackKeys[i];
        if (relX >= bk.xNorm && relX <= bk.xNorm + bk.widthNorm) {
          return bk.midi;
        }
      }
    }

    for (let i = 0; i < whiteKeys.length; i++) {
      const wk = whiteKeys[i];
      if (relX >= wk.xNorm && relX <= wk.xNorm + wk.widthNorm) {
        return wk.midi;
      }
    }

    return null;
  };

  const countUsesOfMidi = (targetMidi: number): number => {
    let count = 0;
    pointerMapRef.current.forEach((m) => {
      if (m === targetMidi) count++;
    });
    return count;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    const midi = hitTestMidi(e.clientX, e.clientY);
    if (midi !== null) {
      const prev = pointerMapRef.current.get(e.pointerId);
      if (prev !== midi) {
        pointerMapRef.current.set(e.pointerId, midi);
        // Velocity subtly reflects vertical strike position on the key
        const rect = e.currentTarget.getBoundingClientRect();
        const relY = Math.max(0.25, Math.min(1, (e.clientY - rect.top) / rect.height));
        onUserNoteOn(midi, 0.65 + relY * 0.35);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerMapRef.current.has(e.pointerId)) return;
    e.preventDefault();

    const prevMidi = pointerMapRef.current.get(e.pointerId);
    const nextMidi = hitTestMidi(e.clientX, e.clientY);

    if (prevMidi === nextMidi) return;

    if (prevMidi !== undefined) {
      pointerMapRef.current.delete(e.pointerId);
      if (countUsesOfMidi(prevMidi) === 0) {
        onUserNoteOff(prevMidi);
      }
    }

    if (nextMidi !== null) {
      pointerMapRef.current.set(e.pointerId, nextMidi);
      onUserNoteOn(nextMidi, 0.82);
    }
  };

  const handlePointerRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    const prevMidi = pointerMapRef.current.get(e.pointerId);
    if (prevMidi !== undefined) {
      pointerMapRef.current.delete(e.pointerId);
      if (countUsesOfMidi(prevMidi) === 0) {
        onUserNoteOff(prevMidi);
      }
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const compactLabels = whiteKeys.length > 36;

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerRelease}
      onPointerCancel={handlePointerRelease}
      className="piano-touch-zone relative w-full h-full bg-[#090B10] select-none overflow-hidden"
      role="application"
      aria-label="Interactive Piano Keyboard"
    >
      {/* Top electric-blue shadow bleed from horizon line */}
      <div
        className="pointer-events-none absolute top-0 left-0 right-0 h-3 z-30"
        style={{
          background: `linear-gradient(to bottom, ${palette.horizonPrimary}88, transparent)`,
        }}
      />

      {/* White Keys */}
      {whiteKeys.map((key) => {
        const isUserActive = userActiveNotes.has(key.midi);
        const autoVis = autoActiveVisuals.get(key.midi);
        const isActive = isUserActive || !!autoVis;
        const activeColor = isUserActive
          ? palette.user.fill
          : autoVis?.color ?? palette.right.fill;
        const activeCore = isUserActive
          ? palette.user.core
          : autoVis?.rimColor ?? palette.right.core;

        const qwerty = qwertyLabels.get(key.midi);
        const isMiddleC = key.midi === 60;
        const isHinted = !isUserActive && (practiceHintMidis?.has(key.midi) ?? false);

        return (
          <div
            key={key.midi}
            style={{
              left: `${key.xNorm * 100}%`,
              width: `${key.widthNorm * 100}%`,
            }}
            className="absolute top-0 bottom-0"
          >
            <div
              className="relative w-full h-full rounded-b-[3px] border-r border-b border-slate-500/75 transition-transform duration-75 flex flex-col justify-end items-center pb-1 sm:pb-1.5 overflow-hidden"
              style={{
                background: isActive
                  ? `linear-gradient(180deg, #FFFFFF 0%, ${activeCore} 20%, ${activeColor} 70%, ${activeColor}E6 100%)`
                  : isHinted
                  ? 'linear-gradient(180deg, #7DD3FC 0%, #BAE6FD 30%, #E0F2FE 100%)'
                  : 'linear-gradient(180deg, #D5DBE6 0%, #F8F9FC 9%, #F3F5F9 86%, #CBD2DF 100%)',
                boxShadow: isActive
                  ? `inset 0 2px 10px #FFFFFF, 0 0 18px ${activeColor}99`
                  : isHinted
                  ? 'inset 0 2px 10px #38BDF8, 0 0 14px rgba(56, 189, 248, 0.7)'
                  : 'inset 0 -3px 4px rgba(15, 23, 42, 0.16), inset 1px 0 0 rgba(255, 255, 255, 0.7)',
                transform: isActive ? 'translateY(1.5px) scaleY(0.992)' : 'translateY(0)',
              }}
            >
              {/* White-hot top impact glow when struck */}
              {isActive && (
                <div
                  className="pointer-events-none absolute top-0 left-0 right-0 h-5"
                  style={{
                    background: `radial-gradient(ellipse at top, #FFFFFF 0%, ${activeCore}AA 55%, transparent 100%)`,
                  }}
                />
              )}

              {/* Subtle labels */}
              <div className="relative z-10 flex flex-col items-center gap-0.5 leading-none pointer-events-none">
                {showKeyLabels && qwerty && (
                  <span
                    className={`font-mono-tabular font-bold rounded px-0.5 py-[1px] ${
                      compactLabels ? 'hidden sm:inline-block text-[8px] leading-none' : 'text-[10px] sm:text-[11px]'
                    } ${
                      isActive || isHinted
                        ? 'text-slate-950 bg-white/80'
                        : 'text-slate-600/90 bg-slate-200/75'
                    }`}
                  >
                    {qwerty}
                  </span>
                )}
                {(showNoteNames || (isMiddleC && !compactLabels)) && (
                  <span
                    className={`font-medium ${
                      compactLabels
                        ? key.pitchClass === 0
                          ? 'hidden sm:inline-block text-[7px] text-slate-500'
                          : 'hidden'
                        : 'text-[9px] sm:text-[10px] text-slate-500'
                    } ${isMiddleC ? 'font-bold text-sky-700' : ''} ${
                      isActive ? 'text-slate-950 font-semibold' : ''
                    }`}
                  >
                    {key.noteName}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {/* Black Keys */}
      {blackKeys.map((key) => {
        const isUserActive = userActiveNotes.has(key.midi);
        const autoVis = autoActiveVisuals.get(key.midi);
        const isActive = isUserActive || !!autoVis;
        const isHinted = !isUserActive && (practiceHintMidis?.has(key.midi) ?? false);
        const activeColor = isUserActive
          ? palette.user.fill
          : autoVis?.color ?? palette.right.fill;
        const activeCore = isUserActive
          ? palette.user.core
          : autoVis?.rimColor ?? palette.right.core;
        const qwerty = qwertyLabels.get(key.midi);

        return (
          <div
            key={key.midi}
            style={{
              left: `${key.xNorm * 100}%`,
              width: `${key.widthNorm * 100}%`,
              height: '62%',
            }}
            className="absolute top-0 z-20 pointer-events-none"
          >
            <div
              className="relative w-full h-full rounded-b-[2.5px] border-x border-b border-black/95 flex flex-col justify-end items-center pb-1.5 overflow-hidden transition-transform duration-75"
              style={{
                background: isActive
                  ? `linear-gradient(180deg, #FFFFFF 0%, ${activeCore} 20%, ${activeColor} 82%, #1C202B 100%)`
                  : isHinted
                  ? 'linear-gradient(180deg, #7DD3FC 0%, #0284C7 60%, #0C4A6E 100%)'
                  : 'linear-gradient(180deg, #2D3240 0%, #151820 58%, #07090D 100%)',
                boxShadow: isActive
                  ? `0 0 14px ${activeColor}, inset 0 2px 6px #FFFFFF`
                  : isHinted
                  ? '0 0 14px rgba(56, 189, 248, 0.9), inset 0 1px 4px #E0F2FE'
                  : '0 4px 6px rgba(0, 0, 0, 0.72), inset 1px 0 0 rgba(255, 255, 255, 0.14), inset -1px 0 0 rgba(255, 255, 255, 0.08), inset 0 -5px 4px rgba(255, 255, 255, 0.06)',
                transform: isActive ? 'translateY(1.5px) scaleY(0.985)' : 'translateY(0)',
              }}
            >
              {showKeyLabels && qwerty && !compactLabels && (
                <span
                  className={`font-mono-tabular text-[8px] sm:text-[9px] font-bold leading-none px-0.5 rounded ${
                    isActive || isHinted ? 'text-slate-950 bg-white/80' : 'text-slate-300/80'
                  }`}
                >
                  {qwerty}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
