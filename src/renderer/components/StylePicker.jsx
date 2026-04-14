import React from 'react';
import { cn } from '../lib/utils';

const STYLES = [
  {
    id: 'tiktok',
    name: 'Viral',
    description: 'Active word boxed in yellow, key word in orange',
    preview: (
      <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 px-2">
        <span className="text-white/70 text-xs font-black uppercase tracking-wide">SO</span>
        <span className="text-white/70 text-xs font-black uppercase tracking-wide">THIS</span>
        <span className="bg-yellow-400 text-black text-xs font-black uppercase tracking-wide px-2 py-0.5 rounded-md">IS</span>
        <span className="text-orange-400 text-xs font-black uppercase tracking-wide">AMAZING</span>
        <span className="text-white/70 text-xs font-black uppercase tracking-wide">RIGHT</span>
      </div>
    ),
  },
  {
    id: 'podcast',
    name: 'Subtitle',
    description: 'Word-by-word karaoke in a dark pill',
    preview: (
      <div className="flex items-end justify-center h-full pb-2">
        <div className="bg-black/80 px-3 py-1.5 rounded-xl flex gap-1.5 flex-wrap justify-center">
          <span className="text-white/45 text-[11px] font-medium">so</span>
          <span className="text-white/45 text-[11px] font-medium">this</span>
          <span className="text-yellow-400 text-[11px] font-bold">is</span>
          <span className="text-white text-[11px] font-medium">amazing</span>
          <span className="text-white text-[11px] font-medium">right</span>
        </div>
      </div>
    ),
  },
  {
    id: 'bold',
    name: 'Bold',
    description: 'Every word in a pill — active in yellow, key in orange',
    preview: (
      <div className="flex flex-wrap gap-1 items-center justify-center px-1">
        <span className="text-white/60 text-[10px] font-black uppercase border border-white/20 bg-white/10 px-1.5 py-0.5 rounded">SO</span>
        <span className="bg-yellow-400 text-black text-[10px] font-black uppercase px-1.5 py-0.5 rounded">THIS</span>
        <span className="text-orange-400 text-[10px] font-black uppercase border border-orange-400/50 bg-orange-400/15 px-1.5 py-0.5 rounded">AMAZING</span>
        <span className="text-white/60 text-[10px] font-black uppercase border border-white/20 bg-white/10 px-1.5 py-0.5 rounded">NOW</span>
      </div>
    ),
  },
  {
    id: 'neon',
    name: 'Neon',
    description: 'Glowing neon text — pink active, cyan highlights',
    preview: (
      <div className="flex flex-wrap gap-x-1.5 items-center justify-center px-2">
        <span className="text-white/60 text-[11px] font-black uppercase" style={{ textShadow: '0 0 4px rgba(255,255,255,0.3)' }}>SO</span>
        <span className="text-fuchsia-300 text-[11px] font-black uppercase" style={{ textShadow: '0 0 8px #D946EF, 0 0 20px #A21CAF' }}>THIS</span>
        <span className="text-cyan-300 text-[11px] font-black uppercase" style={{ textShadow: '0 0 6px #67E8F9, 0 0 14px #0891B2' }}>AMAZING</span>
        <span className="text-white/60 text-[11px] font-black uppercase">NOW</span>
      </div>
    ),
  },
  {
    id: 'meme',
    name: 'Meme',
    description: 'Impact font with black outline, key word in yellow',
    preview: (
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-white text-xs font-black uppercase tracking-wider" style={{ textShadow: '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000' }}>SO THIS IS</span>
        <span className="text-yellow-400 text-xs font-black uppercase tracking-wider" style={{ textShadow: '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000' }}>AMAZING 🔥</span>
      </div>
    ),
  },
];

export default function StylePicker({ value, onChange, compact = false }) {
  return (
    <div className={cn('flex flex-col', compact ? 'gap-1.5' : 'gap-2.5')}>
      {STYLES.map((style) => (
        <button
          key={style.id}
          type="button"
          onClick={() => onChange(style.id)}
          className={cn(
            'flex items-center rounded-xl border text-left transition-all duration-150',
            compact
              ? 'gap-2.5 p-2'
              : 'gap-4 p-3',
            value === style.id
              ? 'border-violet-500 bg-violet-500/10'
              : 'border-white/10 bg-white/5 hover:border-white/30 hover:bg-white/8',
          )}
        >
          <div
            className={cn(
              'flex items-center justify-center shrink-0 rounded-lg bg-black/50 overflow-hidden border border-white/5',
              compact ? 'w-[4.5rem] h-9' : 'w-28 h-14',
            )}
          >
            {style.preview}
          </div>
          <div className="min-w-0 flex-1">
            <p className={cn('text-white font-semibold', compact ? 'text-xs' : 'text-sm')}>
              {style.name}
            </p>
            {!compact && (
              <p className="text-white/45 text-xs mt-0.5 leading-snug">{style.description}</p>
            )}
          </div>
          {value === style.id && (
            <div className="ml-auto w-2 h-2 rounded-full bg-violet-400 shrink-0" />
          )}
        </button>
      ))}
    </div>
  );
}
