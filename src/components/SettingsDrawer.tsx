import React, { useRef } from 'react';
import {
  X,
  Play,
  Volume2,
  VolumeX,
  Sparkles,
  Keyboard,
  Sliders,
  Upload,
  Music2,
  Cable,
  Waves,
  Shuffle,
} from 'lucide-react';
import type { ClassicalSong } from '../data/classicalSongs';
import type { KeyRangePreset } from '../data/keyboardLayout';
import { KEY_RANGE_PRESETS, midiToNoteName } from '../data/keyboardLayout';
import type { MidiDeviceInfo } from '../utils/webMidi';
import {
  INSTRUMENT_PRESETS,
  VISUAL_THEMES,
  pickRandomThemeId,
  type InstrumentId,
  type ParticleDensityId,
  type StageEffectsConfig,
  type VisualThemeId,
} from '../types/piano';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  songs: ClassicalSong[];
  currentSong: ClassicalSong;
  isPlaying: boolean;
  onSelectSong: (song: ClassicalSong) => void;
  onImportMidiFile: (file: File) => void;
  midiImportError: string | null;
  instrument: InstrumentId;
  onInstrumentChange: (id: InstrumentId) => void;
  tempo: number;
  onTempoChange: (tempo: number) => void;
  themeId: VisualThemeId;
  onThemeChange: (id: VisualThemeId) => void;
  density: ParticleDensityId;
  onDensityChange: (d: ParticleDensityId) => void;
  effects: StageEffectsConfig;
  onEffectsChange: (next: StageEffectsConfig) => void;
  rangePreset: KeyRangePreset;
  onRangePresetChange: (preset: KeyRangePreset) => void;
  qwertyBaseMidi: number;
  onShiftQwertyBase: (deltaSemitones: number) => void;
  showKeyLabels: boolean;
  onToggleKeyLabels: () => void;
  showNoteNames: boolean;
  onToggleNoteNames: () => void;
  sustain: boolean;
  onToggleSustain: () => void;
  volume: number;
  onVolumeChange: (v: number) => void;
  muted: boolean;
  onToggleMute: () => void;
  midiSupported: boolean;
  midiConnected: boolean;
  midiDevices: MidiDeviceInfo[];
  selectedMidiDeviceId: string | 'all';
  midiError: string | null;
  onConnectMidi: () => void;
  onSelectMidiDevice: (id: string | 'all') => void;
}

const TEMPO_OPTIONS = [0.5, 0.75, 1.0, 1.25];

const DENSITY_OPTIONS: { id: ParticleDensityId; label: string }[] = [
  { id: 'standard', label: '标准粒子' },
  { id: 'max', label: '爆满 Embers' },
  { id: 'inferno', label: '狂暴 Inferno' },
];

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  songs,
  currentSong,
  isPlaying,
  onSelectSong,
  onImportMidiFile,
  midiImportError,
  instrument,
  onInstrumentChange,
  tempo,
  onTempoChange,
  themeId,
  onThemeChange,
  density,
  onDensityChange,
  effects,
  onEffectsChange,
  rangePreset,
  onRangePresetChange,
  qwertyBaseMidi,
  onShiftQwertyBase,
  showKeyLabels,
  onToggleKeyLabels,
  showNoteNames,
  onToggleNoteNames,
  sustain,
  onToggleSustain,
  volume,
  onVolumeChange,
  muted,
  onToggleMute,
  midiSupported,
  midiConnected,
  midiDevices,
  selectedMidiDeviceId,
  midiError,
  onConnectMidi,
  onSelectMidiDevice,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const toggleFx = (key: keyof StageEffectsConfig) => {
    onEffectsChange({ ...effects, [key]: !effects[key] });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[88vh] overflow-y-auto bg-[#0C1018] border border-white/10 rounded-t-2xl sm:rounded-2xl shadow-2xl text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[#0C1018]/95 backdrop-blur-md border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-sky-400" />
            <h2 className="text-base font-bold tracking-tight">曲库、音色与舞台特效</h2>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="关闭设置"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {/* Classical + Imported + Recorded Library */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-200">
                  世界古典名曲、录制作品与 MIDI 曲库
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  支持导入任意本地 .mid / .midi 文件，直接开启全特效粒子演奏
                </p>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".mid,.midi,audio/midi,audio/x-midi"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      onImportMidiFile(file);
                      e.target.value = '';
                    }
                  }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>导入本地 MIDI</span>
                </button>
              </div>
            </div>

            {midiImportError && (
              <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                {midiImportError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {songs.map((s) => {
                const selected = s.id === currentSong.id;
                const mins = Math.floor(s.duration / 60);
                const secs = Math.floor(s.duration % 60);
                const durStr = `${mins}:${secs.toString().padStart(2, '0')}`;

                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      onSelectSong(s);
                      onClose();
                    }}
                    className={`group text-left px-3.5 py-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                      selected
                        ? 'bg-sky-500/15 border-sky-400/50 text-white'
                        : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07] hover:border-white/20'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm truncate">{s.titleCn}</span>
                        <span className="text-xs text-slate-400 truncate">{s.title}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                        <span className="truncate">{s.composer}</span>
                        <span aria-hidden="true">·</span>
                        <span>{s.year}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{durStr}</span>
                      </div>
                    </div>
                    <div
                      className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                        selected && isPlaying
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-white/10 text-slate-200 group-hover:bg-sky-500/30'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Multi-Instrument Voice Selector */}
          <section className="space-y-2.5 pt-2 border-t border-white/10">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Music2 className="w-4 h-4 text-sky-400" />
              <span>乐器音色切换</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {INSTRUMENT_PRESETS.map((inst) => (
                <button
                  key={inst.id}
                  onClick={() => onInstrumentChange(inst.id)}
                  className={`px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    instrument === inst.id
                      ? 'bg-sky-500/20 border-sky-400 text-white'
                      : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {inst.label}
                </button>
              ))}
            </div>
          </section>

          {/* Creative Stage FX Layers */}
          <section className="space-y-2.5 pt-2 border-t border-white/10">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Waves className="w-4 h-4 text-amber-400" />
              <span>创意舞台光效层</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => toggleFx('shockwaves')}
                className={`px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  effects.shockwaves
                    ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                    : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                音符冲击波环
              </button>
              <button
                onClick={() => toggleFx('starryStrings')}
                className={`px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  effects.starryStrings
                    ? 'bg-indigo-500/20 border-indigo-400/70 text-indigo-200'
                    : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                星空琴弦光幕
              </button>
            </div>
          </section>

          {/* Visual Theme & Particle Density */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-white/10">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>特效颜色主题</span>
                </div>
                <button
                  onClick={() => onThemeChange(pickRandomThemeId(themeId))}
                  className="px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/12 border border-white/10 text-[11px] font-medium text-sky-300 flex items-center gap-1 transition-colors"
                >
                  <Shuffle className="w-3 h-3" />
                  <span>随机配色</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(VISUAL_THEMES) as VisualThemeId[]).map((tid) => {
                  const t = VISUAL_THEMES[tid];
                  const active = tid === themeId;
                  return (
                    <button
                      key={tid}
                      onClick={() => onThemeChange(tid)}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors flex flex-col items-center gap-1.5 ${
                        active
                          ? 'bg-white/12 border-sky-400 text-white'
                          : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.left.fill }} />
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.right.fill }} />
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.accent.fill }} />
                      </div>
                      <span className="whitespace-nowrap">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-sm font-semibold text-slate-200">粒子爆发强度</div>
              <div className="grid grid-cols-3 gap-2">
                {DENSITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onDensityChange(opt.id)}
                    className={`px-2.5 py-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      density === opt.id
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Web MIDI Hardware Connection */}
          <section className="space-y-2.5 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <Cable className="w-4 h-4 text-emerald-400" />
                <span>外接实体电钢琴 (Web MIDI)</span>
              </div>
              <button
                onClick={onConnectMidi}
                disabled={!midiSupported}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  midiConnected
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                    : 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/15 disabled:opacity-40'
                }`}
              >
                {midiConnected ? `已启用 (${midiDevices.length} 台设备)` : '连接 MIDI 琴键'}
              </button>
            </div>

            {midiError && (
              <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-lg px-3 py-2">
                {midiError}
              </div>
            )}

            {midiConnected && (
              <div className="flex flex-wrap items-center gap-2">
                {midiDevices.length === 0 ? (
                  <span className="text-xs text-slate-400">
                    尚未检测到 MIDI 键盘，请通过 USB / 蓝牙连接电钢琴后即可直接弹奏。
                  </span>
                ) : (
                  <>
                    <button
                      onClick={() => onSelectMidiDevice('all')}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs ${
                        selectedMidiDeviceId === 'all'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-white/5 border-white/10 text-slate-300'
                      }`}
                    >
                      全部设备
                    </button>
                    {midiDevices.map((dev) => (
                      <button
                        key={dev.id}
                        onClick={() => onSelectMidiDevice(dev.id)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs ${
                          selectedMidiDeviceId === dev.id
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}
                      >
                        {dev.name}
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </section>

          {/* Playback Speed & Audio Volume */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-white/10">
            <div className="space-y-2.5">
              <div className="text-sm font-semibold text-slate-200">演奏 / 跟弹倍速</div>
              <div className="grid grid-cols-4 gap-2">
                {TEMPO_OPTIONS.map((spd) => (
                  <button
                    key={spd}
                    onClick={() => onTempoChange(spd)}
                    className={`py-2 rounded-lg border text-xs font-mono-tabular font-semibold transition-colors ${
                      tempo === spd
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-sm font-semibold text-slate-200">
                <span>主音量</span>
                <span className="font-mono-tabular text-xs text-slate-400">
                  {muted ? '静音' : `${Math.round(volume * 100)}%`}
                </span>
              </div>
              <div className="flex items-center gap-3 pt-1">
                <button
                  onClick={onToggleMute}
                  className="min-h-[38px] min-w-[38px] rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
                  aria-label={muted ? '取消静音' : '静音'}
                >
                  {muted ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-sky-400" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={muted ? 0 : volume}
                  onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                  className="embers-slider w-full"
                  aria-label="音量调节"
                />
              </div>
            </div>
          </section>

          {/* Keyboard Range & Key Mapping Controls */}
          <section className="space-y-3 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <Keyboard className="w-4 h-4 text-sky-400" />
                <span>琴键数量与键位映射</span>
              </div>
              <span className="text-xs text-slate-400">默认 88 全键，也可按需缩放</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {KEY_RANGE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => onRangePresetChange(preset)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    rangePreset.id === preset.id
                      ? 'bg-sky-500/20 border-sky-400 text-white'
                      : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">电脑键盘起始音区:</span>
                <button
                  onClick={() => onShiftQwertyBase(-12)}
                  disabled={qwertyBaseMidi <= 24}
                  className="px-2.5 py-1.5 rounded-md bg-white/5 border border-white/10 text-xs font-medium hover:bg-white/10 disabled:opacity-40"
                >
                  -1 八度
                </button>
                <span className="font-mono-tabular text-xs font-bold text-sky-300 px-1.5">
                  {midiToNoteName(qwertyBaseMidi)}
                </span>
                <button
                  onClick={() => onShiftQwertyBase(12)}
                  disabled={qwertyBaseMidi >= 72}
                  className="px-2.5 py-1.5 rounded-md bg-white/5 border border-white/10 text-xs font-medium hover:bg-white/10 disabled:opacity-40"
                >
                  +1 八度
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={onToggleSustain}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    sustain
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                      : 'bg-white/5 border-white/10 text-slate-400'
                  }`}
                >
                  延音踏板 (空格)
                </button>
                <button
                  onClick={onToggleKeyLabels}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    showKeyLabels
                      ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                      : 'bg-white/5 border-white/10 text-slate-400'
                  }`}
                >
                  键盘键位提示
                </button>
                <button
                  onClick={onToggleNoteNames}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    showNoteNames
                      ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                      : 'bg-white/5 border-white/10 text-slate-400'
                  }`}
                >
                  显示音名
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
