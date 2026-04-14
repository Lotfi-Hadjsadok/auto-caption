import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, FolderOpen, RotateCcw, Play, Film, Sparkles, Ratio as RatioIcon } from 'lucide-react';
import { useProjectStore } from '../store/useProjectStore';
import { useEditorStore } from '../store/useEditorStore';
import { useRenderStore } from '../store/useRenderStore';
import StylePicker from '../components/StylePicker';
import RenderProgress from '../components/RenderProgress';
import { Button } from '../components/ui/button';
import { api } from '../lib/api';
import { cn } from '../lib/utils';

const RATIOS = [
  {
    key: 'source',
    label: 'Same as video',
    sub: 'Match source aspect ratio',
    isSource: true,
  },
  { key: '9:16',  label: 'TikTok / Shorts',    sub: '1080 × 1920',  w: 9,  h: 16 },
  { key: '16:9',  label: 'YouTube',             sub: '1920 × 1080',  w: 16, h: 9  },
  { key: '1:1',   label: 'Square',              sub: '1080 × 1080',  w: 1,  h: 1  },
  { key: '4:5',   label: 'Instagram Portrait',  sub: '1080 × 1350',  w: 4,  h: 5  },
  { key: '4:3',   label: 'Standard',            sub: '1440 × 1080',  w: 4,  h: 3  },
];

export default function Export() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentProject, setCurrentProject } = useProjectStore();
  const { selectedStyle, setStyle, captionCustomStyles } = useEditorStore();
  const {
    render,
    progress,
    phase,
    status,
    outputPath,
    errorMessage,
    startRender,
    cancelRender,
    handleProgress,
    reset,
  } = useRenderStore();

  const phaseHint =
    phase === 'browser'
      ? 'Downloading Chrome for rendering (first run only, ~90 MB)…'
      : phase === 'bundling'
        ? 'Bundling the Remotion project (webpack; first run is slower)…'
        : phase === 'composition'
          ? 'Loading composition…'
          : phase === 'encoding'
            ? 'Rendering and encoding frames…'
            : null;

  const [renderLogs, setRenderLogs] = useState([]);
  const [ratio, setRatio] = useState('source');
  const logScrollRef = useRef(null);

  const selectedRatioLabel = RATIOS.find((r) => r.key === ratio)?.label ?? ratio;
  const selectedLanguage = currentProject?.captionLanguage || 'en';

  useEffect(() => {
    reset();
    setRenderLogs([]);

    const init = async () => {
      const project = await api.getProject(id);
      setCurrentProject(project);
    };
    init();

    const unsubscribe = window.api.onProgress((data) => {
      if (data.projectId === id) handleProgress(data);
    });
    return () => {
      unsubscribe();
    };
  }, [id]);

  useEffect(() => {
    const unsub =
      typeof window.api.onRenderLog === 'function'
        ? window.api.onRenderLog((data) => {
            if (data.projectId !== id) return;
            setRenderLogs((prev) => {
              const time = new Date(data.at).toLocaleTimeString();
              const line = `[${time}] ${data.message}`;
              const next = [...prev, line];
              return next.length > 400 ? next.slice(-400) : next;
            });
          })
        : () => {};
    return unsub;
  }, [id]);

  useEffect(() => {
    if (renderLogs.length === 0) return;
    logScrollRef.current?.scrollTo({ top: logScrollRef.current.scrollHeight });
  }, [renderLogs]);

  const handleRender = async () => {
    setRenderLogs([]);
    await startRender(id, selectedStyle, ratio, captionCustomStyles);
  };

  const handleExport = async () => {
    const destDir = await api.selectExportDir();
    if (!destDir || !render) return;
    const dest = await api.exportRender(render.id, destDir);
    alert(`Exported to: ${dest}`);
  };

  const handleOpenInFinder = () => {
    if (outputPath) {
      api.showItemInFolder(outputPath);
    }
  };

  const handleStyleChange = (nextStyle) => {
    setStyle(nextStyle);
    api.updateSettings({ defaultStyle: nextStyle }).catch((err) => {
      console.error(err);
    });
  };

  const settingsLocked = status === 'rendering';

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#0a0a0a] text-white">
      <header className="flex h-[52px] shrink-0 items-center gap-3 border-b border-white/10 bg-[#0f0f0f]/95 px-4 backdrop-blur-sm">
        <Button variant="ghost" size="icon" onClick={() => navigate(`/editor/${id}`)} className="shrink-0">
          <ArrowLeft className="h-4 w-4 text-white/60" />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold text-white">Export video</h1>
          {currentProject?.name && (
            <p className="truncate text-[11px] text-white/40">{currentProject.name}</p>
          )}
        </div>
      </header>

      {status === 'idle' ? (
        <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3 sm:px-5 md:overflow-hidden">
          <p className="shrink-0 text-[11px] leading-snug text-white/45 sm:text-xs">
            Choose style and aspect ratio, then start — frame-by-frame render may take a few minutes.
          </p>

          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden md:grid-cols-2 md:gap-4">
            <section
              className={cn(
                'flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-3 shadow-lg shadow-black/20 sm:p-4',
                settingsLocked && 'pointer-events-none opacity-50',
              )}
            >
              <div className="mb-2 flex shrink-0 items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-violet-500/25 bg-violet-500/20">
                  <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs font-semibold text-white">Caption style</h2>
                  <p className="text-[10px] text-white/40">Look of on-screen text</p>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">
                <StylePicker value={selectedStyle} onChange={handleStyleChange} compact />
              </div>
            </section>

            <section
              className={cn(
                'flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-3 shadow-lg shadow-black/20 sm:p-4',
                settingsLocked && 'pointer-events-none opacity-50',
              )}
            >
              <div className="mb-2 flex shrink-0 items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/15">
                  <RatioIcon className="h-3.5 w-3.5 text-emerald-300/90" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs font-semibold text-white">Aspect ratio</h2>
                  <p className="text-[10px] text-white/40">Export frame size</p>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2">
                  {RATIOS.map((r) => {
                    const selected = ratio === r.key;
                    if (r.isSource) {
                      return (
                        <button
                          key={r.key}
                          type="button"
                          onClick={() => setRatio(r.key)}
                          disabled={settingsLocked}
                          className={cn(
                            'col-span-2 flex flex-row items-center gap-2 rounded-lg border p-2 text-left transition-colors sm:col-span-3',
                            selected
                              ? 'border-violet-500/80 bg-violet-500/15 ring-1 ring-violet-500/30'
                              : 'border-white/10 bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.06]',
                            settingsLocked && 'cursor-not-allowed',
                          )}
                        >
                          <div
                            className={cn(
                              'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border-2',
                              selected ? 'border-violet-400 bg-violet-500/20' : 'border-white/20 bg-white/[0.04]',
                            )}
                          >
                            <Film className={cn('h-3.5 w-3.5', selected ? 'text-violet-300' : 'text-white/55')} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className={cn('text-[11px] font-medium', selected ? 'text-violet-200' : 'text-white/85')}>
                              {r.label}
                            </p>
                            <p className="text-[9px] text-white/38">{r.sub}</p>
                          </div>
                        </button>
                      );
                    }
                    const previewH = r.w >= r.h
                      ? Math.round(20 * (r.h / r.w))
                      : 20;
                    const previewW = r.w >= r.h
                      ? 20
                      : Math.round(20 * (r.w / r.h));
                    return (
                      <button
                        key={r.key}
                        type="button"
                        onClick={() => setRatio(r.key)}
                        disabled={settingsLocked}
                        className={cn(
                          'flex min-h-0 flex-col items-center justify-center gap-1 rounded-lg border p-1.5 text-center transition-colors',
                          selected
                            ? 'border-violet-500/80 bg-violet-500/12 ring-1 ring-violet-500/25'
                            : 'border-white/10 bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.06]',
                          settingsLocked && 'cursor-not-allowed',
                        )}
                      >
                        <div
                          className={cn(
                            'shrink-0 rounded border-2',
                            selected ? 'border-violet-400' : 'border-white/28',
                          )}
                          style={{ width: previewW, height: previewH }}
                        />
                        <div className="px-0.5">
                          <p
                            className={cn(
                              'line-clamp-2 text-[9px] font-medium leading-tight sm:text-[10px]',
                              selected ? 'text-violet-200' : 'text-white/80',
                            )}
                          >
                            {r.label}
                          </p>
                          <p className="mt-0.5 tabular-nums text-[8px] text-white/35">{r.key}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          <section className="shrink-0 rounded-2xl border border-violet-500/25 bg-gradient-to-b from-violet-500/[0.08] via-[#12121a] to-[#0a0a0f] p-4 shadow-xl shadow-black/40">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="flex min-w-0 gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/25">
                  <Play className="ml-0.5 h-5 w-5 text-violet-300" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-white">Ready to render</h3>
                  <p className="truncate text-[11px] text-white/45 sm:text-xs">
                    <span className="text-white/70">{selectedRatioLabel}</span>
                    {' · '}
                    <span className="capitalize text-white/70">{selectedStyle}</span>
                  </p>
                  <p className="truncate text-[11px] text-white/45 sm:text-xs">
                    Language: <span className="uppercase text-white/70">{selectedLanguage}</span>
                  </p>
                </div>
              </div>
              <Button
                onClick={handleRender}
                className="h-10 shrink-0 bg-violet-600 px-6 text-sm font-medium text-white shadow-lg shadow-violet-900/30 hover:bg-violet-500 sm:h-11 sm:px-8"
              >
                Start rendering
              </Button>
            </div>
          </section>
        </main>
      ) : (
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 py-3 sm:px-5">
          <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-4 overflow-y-auto pb-4">
            <RenderProgress
              status={status}
              progress={progress}
              detail={
                status === 'failed'
                  ? errorMessage
                  : status === 'rendering'
                    ? phaseHint || 'Preparing render (browser, bundle, then frames)…'
                    : undefined
              }
            />

            {renderLogs.length > 0 && (
              <div className="w-full shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/50">
                <p className="border-b border-white/10 bg-white/[0.03] px-3 py-1.5 text-[10px] font-medium text-white/45">
                  Render log
                  {api.isPackaged === false ? (
                    <>
                      {' '}
                      (<span className="font-mono text-white/60">npm start</span> terminal)
                    </>
                  ) : (
                    ' (technical details)'
                  )}
                </p>
                <pre
                  ref={logScrollRef}
                  className="max-h-36 overflow-y-auto p-2 text-left font-mono text-[10px] leading-relaxed text-emerald-400/90 [scrollbar-width:thin] sm:max-h-44 sm:text-[11px]"
                >
                  {renderLogs.join('\n')}
                </pre>
              </div>
            )}

            {status === 'done' && outputPath && (
              <div className="flex shrink-0 flex-col gap-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                  <p className="mb-1 text-[10px] text-white/40">Output file</p>
                  <p className="break-all font-mono text-xs text-white">{outputPath}</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    variant="outline"
                    className="flex-1 border-white/20 text-white/80 hover:bg-white/10 hover:text-white"
                    onClick={handleOpenInFinder}
                  >
                    <FolderOpen className="h-4 w-4" />
                    Show in Finder
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 border-white/20 text-white/80 hover:bg-white/10 hover:text-white"
                    onClick={handleExport}
                  >
                    Save a copy…
                  </Button>
                </div>
                <Button
                  onClick={() => {
                    reset();
                  }}
                  variant="outline"
                  className="w-full border-white/20 text-white/75 hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                  Render again
                </Button>
              </div>
            )}

            {status === 'failed' && (
              <div className="flex shrink-0 flex-col gap-3">
                {errorMessage && (
                  <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-left">
                    <p className="text-sm font-medium text-red-400">Render failed</p>
                    <p className="mt-1 break-all font-mono text-[11px] text-red-300/90">{errorMessage}</p>
                  </div>
                )}
                <Button onClick={handleRender} className="h-10 bg-violet-600 text-white hover:bg-violet-500">
                  <RotateCcw className="h-4 w-4" />
                  Retry render
                </Button>
              </div>
            )}

            {status === 'rendering' && (
              <Button
                variant="outline"
                className="w-fit shrink-0 border-red-500/35 text-red-400 hover:bg-red-500/10"
                onClick={cancelRender}
              >
                Cancel render
              </Button>
            )}
          </div>
        </main>
      )}
    </div>
  );
}
