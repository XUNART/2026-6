import React from 'react';
import { Award, RotateCcw, Music } from 'lucide-react';
import type { ClassicalSong } from '../data/classicalSongs';
import type { PracticeStats } from '../types/piano';

interface PracticeSummaryModalProps {
  stats: PracticeStats;
  song: ClassicalSong;
  onReplay: () => void;
  onOpenLibrary: () => void;
  onClose: () => void;
}

export const PracticeSummaryModal: React.FC<PracticeSummaryModalProps> = ({
  stats,
  song,
  onReplay,
  onOpenLibrary,
  onClose,
}) => {
  if (!stats.finished) return null;

  const judgedCount = stats.perfect + stats.great + stats.good + stats.miss;
  const weightedHits = stats.perfect + stats.great * 0.8 + stats.good * 0.5;
  const accuracy = judgedCount > 0 ? Math.round((weightedHits / judgedCount) * 100) : 100;

  let rank = 'B';
  if (accuracy >= 96) rank = 'S+';
  else if (accuracy >= 90) rank = 'S';
  else if (accuracy >= 80) rank = 'A';
  else if (accuracy < 60) rank = 'C';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0B101A] border border-white/15 p-6 shadow-2xl text-slate-100 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs text-sky-400 font-semibold">跟弹挑战结算</div>
            <h2 className="text-xl font-extrabold tracking-tight text-white mt-0.5">
              {song.titleCn}
            </h2>
            <p className="text-xs text-slate-400">
              {song.composer} · {song.title}
            </p>
          </div>
          <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-400/40 flex flex-col items-center justify-center">
            <Award className="w-4 h-4 text-amber-300 mb-0.5" />
            <span className="font-mono-tabular text-lg font-black text-white leading-none">
              {rank}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl bg-white/[0.04] border border-white/10 py-3 px-2">
            <div className="text-[11px] text-slate-400">总分</div>
            <div className="font-mono-tabular text-lg font-bold text-white mt-0.5">
              {stats.score}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 py-3 px-2">
            <div className="text-[11px] text-slate-400">准确率</div>
            <div className="font-mono-tabular text-lg font-bold text-emerald-300 mt-0.5">
              {accuracy}%
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 py-3 px-2">
            <div className="text-[11px] text-slate-400">最高连击</div>
            <div className="font-mono-tabular text-lg font-bold text-amber-300 mt-0.5">
              {stats.maxCombo}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center text-xs">
          <div className="rounded-lg bg-amber-400/10 border border-amber-400/25 py-2">
            <div className="text-amber-300 font-bold">PERFECT</div>
            <div className="font-mono-tabular text-white font-semibold mt-0.5">{stats.perfect}</div>
          </div>
          <div className="rounded-lg bg-sky-400/10 border border-sky-400/25 py-2">
            <div className="text-sky-300 font-bold">GREAT</div>
            <div className="font-mono-tabular text-white font-semibold mt-0.5">{stats.great}</div>
          </div>
          <div className="rounded-lg bg-emerald-400/10 border border-emerald-400/25 py-2">
            <div className="text-emerald-300 font-bold">GOOD</div>
            <div className="font-mono-tabular text-white font-semibold mt-0.5">{stats.good}</div>
          </div>
          <div className="rounded-lg bg-rose-400/10 border border-rose-400/25 py-2">
            <div className="text-rose-300 font-bold">MISS</div>
            <div className="font-mono-tabular text-white font-semibold mt-0.5">{stats.miss}</div>
          </div>
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            onClick={onReplay}
            className="flex-1 min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>再练一次</span>
          </button>
          <button
            onClick={onOpenLibrary}
            className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors"
          >
            <Music className="w-4 h-4" />
            <span>换一首</span>
          </button>
        </div>
      </div>
    </div>
  );
};
