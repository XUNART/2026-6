import type { NoteHand } from '../data/classicalSongs';

export type VisualThemeId =
  | 'embers'
  | 'magenta'
  | 'aurora'
  | 'cyber'
  | 'sakura'
  | 'solar';
export type ParticleDensityId = 'standard' | 'max' | 'inferno';
export type PlayMode = 'demo' | 'practice' | 'free';
export type InstrumentId = 'grand' | 'epiano' | 'musicbox' | 'synth';
export type JudgmentKind = 'PERFECT' | 'GREAT' | 'GOOD' | 'MISS';

export interface ActiveKeyVisual {
  color: string;
  glowColor: string;
  rimColor: string;
  intensity: number; // 0..1
  hand: NoteHand | 'user';
}

export interface StageEffectsConfig {
  shockwaves: boolean;
  starryStrings: boolean;
}

export interface PracticeJudgmentEvent {
  id: number;
  kind: JudgmentKind;
  combo: number;
  timestamp: number;
}

export interface PracticeStats {
  score: number;
  combo: number;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  totalNotes: number;
  finished: boolean;
}

export interface ThemePalette {
  id: VisualThemeId;
  name: string;
  left: { fill: string; core: string; rim: string; glow: string };
  right: { fill: string; core: string; rim: string; glow: string };
  accent: { fill: string; core: string; rim: string; glow: string };
  user: { fill: string; core: string; rim: string; glow: string };
  horizonPrimary: string;
  horizonCore: string;
}

export const VISUAL_THEMES: Record<VisualThemeId, ThemePalette> = {
  embers: {
    id: 'embers',
    name: '烈焰余烬',
    left: {
      fill: '#1D7BFF',
      core: '#78C2FF',
      rim: '#BFE4FF',
      glow: '#2997FF',
    },
    right: {
      fill: '#D8F528',
      core: '#F4FF9E',
      rim: '#FBFFD6',
      glow: '#CEEE1B',
    },
    accent: {
      fill: '#FF921C',
      core: '#FFD080',
      rim: '#FFF0CC',
      glow: '#FF7B00',
    },
    user: {
      fill: '#FF9E1B',
      core: '#FFD68A',
      rim: '#FFF3D1',
      glow: '#FF8400',
    },
    horizonPrimary: '#1A8CFF',
    horizonCore: '#9FE2FF',
  },
  magenta: {
    id: 'magenta',
    name: '霓虹紫玫',
    left: {
      fill: '#238CFF',
      core: '#7CC6FF',
      rim: '#C7EAFF',
      glow: '#238CFF',
    },
    right: {
      fill: '#EA5CFF',
      core: '#F8B0FF',
      rim: '#FFE3FF',
      glow: '#E642FF',
    },
    accent: {
      fill: '#FFB01F',
      core: '#FFE08A',
      rim: '#FFF5CC',
      glow: '#FFA200',
    },
    user: {
      fill: '#F066FF',
      core: '#FAB8FF',
      rim: '#FFE8FF',
      glow: '#E84AFF',
    },
    horizonPrimary: '#1E88FF',
    horizonCore: '#A3E4FF',
  },
  aurora: {
    id: 'aurora',
    name: '极光幻境',
    left: {
      fill: '#0FD9A8',
      core: '#87FFE0',
      rim: '#D1FFF3',
      glow: '#00E5B0',
    },
    right: {
      fill: '#38BDF8',
      core: '#A6E3FF',
      rim: '#E0F5FF',
      glow: '#0EA5E9',
    },
    accent: {
      fill: '#A855F7',
      core: '#DAB6FF',
      rim: '#F3E8FF',
      glow: '#9333EA',
    },
    user: {
      fill: '#38BDF8',
      core: '#A6E3FF',
      rim: '#E0F5FF',
      glow: '#0EA5E9',
    },
    horizonPrimary: '#06B6D4',
    horizonCore: '#A5F3FC',
  },
  cyber: {
    id: 'cyber',
    name: '深海电音',
    left: {
      fill: '#2563EB',
      core: '#93C5FD',
      rim: '#DBEAFE',
      glow: '#3B82F6',
    },
    right: {
      fill: '#06E5FF',
      core: '#A5F8FF',
      rim: '#ECFEFF',
      glow: '#00D8FF',
    },
    accent: {
      fill: '#F8FAFC',
      core: '#FFFFFF',
      rim: '#FFFFFF',
      glow: '#BAE6FD',
    },
    user: {
      fill: '#22D3EE',
      core: '#A5F3FC',
      rim: '#ECFEFF',
      glow: '#06B6D4',
    },
    horizonPrimary: '#00C2FF',
    horizonCore: '#CFFAFE',
  },
  sakura: {
    id: 'sakura',
    name: '樱落星河',
    left: {
      fill: '#8B5CF6',
      core: '#C4B5FD',
      rim: '#EDE9FE',
      glow: '#7C3AED',
    },
    right: {
      fill: '#FF6B9E',
      core: '#FFB8D0',
      rim: '#FFE4EE',
      glow: '#F43F85',
    },
    accent: {
      fill: '#FFAB76',
      core: '#FFD8BF',
      rim: '#FFF1E6',
      glow: '#FB923C',
    },
    user: {
      fill: '#FB7185',
      core: '#FECDD3',
      rim: '#FFF1F2',
      glow: '#F43F5E',
    },
    horizonPrimary: '#EC4899',
    horizonCore: '#FBCFE8',
  },
  solar: {
    id: 'solar',
    name: '日冕金芒',
    left: {
      fill: '#EF4444',
      core: '#FCA5A5',
      rim: '#FEE2E2',
      glow: '#DC2626',
    },
    right: {
      fill: '#FACC15',
      core: '#FEF08A',
      rim: '#FEFCE8',
      glow: '#EAB308',
    },
    accent: {
      fill: '#FB923C',
      core: '#FED7AA',
      rim: '#FFF7ED',
      glow: '#F97316',
    },
    user: {
      fill: '#F59E0B',
      core: '#FDE68A',
      rim: '#FFFBEB',
      glow: '#D97706',
    },
    horizonPrimary: '#F97316',
    horizonCore: '#FDE68A',
  },
};

export function pickRandomThemeId(exclude?: VisualThemeId): VisualThemeId {
  const keys = Object.keys(VISUAL_THEMES) as VisualThemeId[];
  const candidates = exclude ? keys.filter((k) => k !== exclude) : keys;
  return candidates[Math.floor(Math.random() * candidates.length)] ?? 'embers';
}

export const INSTRUMENT_PRESETS: Array<{ id: InstrumentId; label: string; shortLabel: string }> = [
  { id: 'grand', label: '三角大钢琴 (Grand)', shortLabel: '三角钢琴' },
  { id: 'epiano', label: '经典电钢 (Rhodes)', shortLabel: '电钢' },
  { id: 'musicbox', label: '水晶八音盒 (Celesta)', shortLabel: '八音盒' },
  { id: 'synth', label: '梦幻合成器 (Synth Pad)', shortLabel: '合成器' },
];
