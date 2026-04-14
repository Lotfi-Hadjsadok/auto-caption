import React from 'react';
import { CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { Progress } from './ui/progress';
import { cn } from '../lib/utils';

export default function RenderProgress({ status, progress, detail }) {
  return (
    <div className="flex flex-col items-center gap-6 py-8">
      <div className={cn(
        'flex items-center justify-center w-20 h-20 rounded-full',
        status === 'done' ? 'bg-green-500/20' :
        status === 'failed' ? 'bg-red-500/20' :
        'bg-violet-500/20'
      )}>
        {status === 'done' ? (
          <CheckCircle className="w-10 h-10 text-green-400" />
        ) : status === 'failed' ? (
          <XCircle className="w-10 h-10 text-red-400" />
        ) : (
          <Loader2 className="w-10 h-10 text-violet-400 animate-spin" />
        )}
      </div>

      <div className="w-full max-w-sm text-center">
        <p className="text-white font-semibold text-lg mb-1">
          {status === 'done' ? 'Render complete!' :
           status === 'failed' ? 'Render failed' :
           'Rendering video…'}
        </p>
        {detail && <p className="text-white/40 text-sm">{detail}</p>}
      </div>

      {(status === 'rendering' || status === 'idle') && (
        <div className="w-full max-w-sm">
          <Progress value={progress} className="h-2" />
          <p className="text-white/40 text-xs text-right mt-1">{progress}%</p>
        </div>
      )}
    </div>
  );
}
