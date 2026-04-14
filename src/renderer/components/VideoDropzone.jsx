import React, { useState, useRef } from 'react';
import { Upload, Film } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './ui/button';
import { api } from '../lib/api';

export default function VideoDropzone({ onVideoSelected }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const handleFile = (filePath) => {
    if (!filePath) return;
    onVideoSelected(filePath);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('video/')) {
      handleFile(file.path);
    }
  };

  const handleBrowse = async () => {
    const filePath = await api.selectVideo();
    if (filePath) handleFile(filePath);
  };

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={cn(
        'relative flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed transition-all duration-200 p-12 cursor-pointer',
        dragging
          ? 'border-violet-500 bg-violet-500/10 scale-[1.01]'
          : 'border-white/20 hover:border-white/40 hover:bg-white/5'
      )}
      onClick={handleBrowse}
    >
      <div className={cn(
        'flex items-center justify-center w-16 h-16 rounded-2xl transition-colors',
        dragging ? 'bg-violet-500/20' : 'bg-white/10'
      )}>
        {dragging ? (
          <Film className="w-8 h-8 text-violet-400" />
        ) : (
          <Upload className="w-8 h-8 text-white/50" />
        )}
      </div>

      <div className="text-center">
        <p className="text-white font-medium">
          {dragging ? 'Drop it here' : 'Drop your video here'}
        </p>
        <p className="text-white/40 text-sm mt-1">
          MP4, MOV, AVI, MKV, WEBM supported
        </p>
      </div>

      <Button
        variant="outline"
        size="sm"
        onClick={(e) => { e.stopPropagation(); handleBrowse(); }}
        className="border-white/20 text-white/70 hover:text-white hover:border-white/40"
      >
        Browse files
      </Button>
    </div>
  );
}
