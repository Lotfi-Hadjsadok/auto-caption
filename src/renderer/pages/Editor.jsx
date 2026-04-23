import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Play, Pause, Wand2, Loader2, AlertCircle, RefreshCw, Globe,
  ChevronDown, ChevronRight as ChevronClosed,
  Download, FolderOpen, X, CheckCircle2, Film,
} from 'lucide-react';

const LANGUAGES = [
  { code: 'ar', label: 'Arabic' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'it', label: 'Italian' },
  { code: 'nl', label: 'Dutch' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'zh', label: 'Chinese' },
  { code: 'ru', label: 'Russian' },
  { code: 'pl', label: 'Polish' },
  { code: 'tr', label: 'Turkish' },
  { code: 'uk', label: 'Ukrainian' },
  { code: 'hi', label: 'Hindi' },
  { code: 'sv', label: 'Swedish' },
  { code: 'no', label: 'Norwegian' },
  { code: 'da', label: 'Danish' },
  { code: 'fi', label: 'Finnish' },
  { code: 'id', label: 'Indonesian' },
];
import { useProjectStore } from '../store/useProjectStore';
import { useEditorStore } from '../store/useEditorStore';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import StylePicker from '../components/StylePicker';
import CaptionStyleControls from '../components/CaptionStyleControls';
import GoogleFontsLink from '../components/GoogleFontsLink';
import CaptionEditor from '../components/CaptionEditor';
import CaptionPreview from '../components/CaptionPreview';
import { api, fileUrlFromPath } from '../lib/api';
import { DEFAULT_CAPTION_STYLES } from '../lib/captionStyleUtils';
import {
  getOutputPixelSize,
  OUTPUT_ASPECT_PRESETS,
} from '../lib/outputAspectPresets.js';
import { cn } from '../lib/utils';

const PROCESSING_STAGES = {
  extracting: 'Extracting audio…',
  cleaning: 'Cleaning transcript with Gemini…',
  captioning: 'Building captions…',
};

const TRANSCRIPTION_MODELS = [
  { value: 'deepgram', label: 'Deepgram Nova' },
  { value: 'whisper', label: 'OpenAI Whisper' },
];

export default function Editor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentProject, setCurrentProject, refreshProject, updateProjectStatus } = useProjectStore();
  const {
    captions,
    selectedStyle,
    loadCaptions,
    setStyle,
    loading: captionsLoading,
    reset: resetEditor,
    outputAspectPresetId,
    setOutputAspectPresetId,
  } = useEditorStore();
  const [processing, setProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState('');
  const [language, setLanguage] = useState('');
  const [transcriptionModel, setTranscriptionModel] = useState(
    () => localStorage.getItem('preferredModel') || 'deepgram'
  );
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  /** Intrinsic size — wrapper uses same aspect as video so caption % positions match preview (object-fit contain). */
  const [videoIntrinsicSize, setVideoIntrinsicSize] = useState(null);
  const videoRef = useRef(null);
  const currentRenderIdRef = useRef(null);
  const captionFontId = useEditorStore((s) => s.captionCustomStyles.fontFamily);
  const captionCustomStylesForExport = useEditorStore((s) => s.captionCustomStyles);

  const outputPixelSize = useMemo(() => {
    const iw =
      videoIntrinsicSize?.w ??
      (typeof videoRef.current?.videoWidth === 'number' && videoRef.current.videoWidth > 0
        ? videoRef.current.videoWidth
        : 0);
    const ih =
      videoIntrinsicSize?.h ??
      (typeof videoRef.current?.videoHeight === 'number' && videoRef.current.videoHeight > 0
        ? videoRef.current.videoHeight
        : 0);
    return getOutputPixelSize(outputAspectPresetId, iw, ih);
  }, [outputAspectPresetId, videoIntrinsicSize?.w, videoIntrinsicSize?.h]);

  // ── Render / export state ──────────────────────────────────────────────────
  const [renderState, setRenderState] = useState('idle'); // idle | bundling | rendering | done | failed | cancelled
  /** 0–100, authoritative from main (`percent`); bar uses this with a short transition so visible movement stays smooth. */
  const [renderPercent, setRenderPercent] = useState(0);
  const [renderIndeterminate, setRenderIndeterminate] = useState(false);
  const [renderFrameInfo, setRenderFrameInfo] = useState(null);
  const [renderLabel, setRenderLabel] = useState('');
  const [renderOutputPath, setRenderOutputPath] = useState(null);
  const [renderError, setRenderError] = useState(null);
  const [currentRenderId, setCurrentRenderId] = useState(null);
  const [fps, setFps] = useState(30);
  const [recommendedFps, setRecommendedFps] = useState(30);
  /** Flips true the moment the user clicks Export, flips false on done/failed/cancelled. While true we accept progress events even before `currentRenderIdRef.current` is set (avoids dropping the first event). */
  const renderPendingRef = useRef(false);
  /** Tracks the last stage observed in the progress stream so we can reset `renderPercent` on the bundling→rendering transition. */
  const lastStageRef = useRef(null);
  // ──────────────────────────────────────────────────────────────────────────

  const [activeLookPanel, setActiveLookPanel] = useState(() => {
    const saved = localStorage.getItem('editorLookPanel');
    if (saved === 'style' || saved === 'customize' || saved === 'translate') return saved;
    if (saved === '') return null;
    if (localStorage.getItem('editorVideoTranslateOpen') === '1') return 'translate';
    const styleClosed = localStorage.getItem('editorCaptionStyleOpen') === '0';
    const customizeClosed = localStorage.getItem('editorCustomizeOpen') === '0';
    if (styleClosed && customizeClosed) return null;
    if (!styleClosed) return 'style';
    if (!customizeClosed) return 'customize';
    return 'style';
  });

  const toggleLookPanel = (id) => {
    setActiveLookPanel((cur) => {
      const next = cur === id ? null : id;
      localStorage.setItem('editorLookPanel', next ?? '');
      return next;
    });
  };

  useEffect(() => {
    resetEditor();
    setCurrentProject(null);
    setVideoIntrinsicSize(null);

    const init = async () => {
      const [project, settings] = await Promise.all([
        api.getProject(id),
        api.getSettings().catch(() => null),
      ]);
      setCurrentProject(project);
      if (settings?.defaultStyle) {
        setStyle(settings.defaultStyle);
      }
      if (!project?.captionLanguage && settings?.defaultTranscriptionModel) {
        setTranscriptionModel(settings.defaultTranscriptionModel);
      }
      if (project.status === 'ready' || project.status === 'done') {
        await loadCaptions(id);
        setLanguage(useEditorStore.getState().captionLanguage || '');
      } else if (project?.captionLanguage) {
        const lang = String(project.captionLanguage)
          .trim()
          .toLowerCase()
          .split(/[-_]/)[0];
        setLanguage(lang);
        useEditorStore.setState({ captionLanguage: lang });
      }
    };
    init();

    const unsubscribe = window.api.onProgress(async (data) => {
      if (data.projectId !== id) return;
      if (data.stage === 'extracting') {
        useEditorStore.getState().clearCaptions();
      }
      if (PROCESSING_STAGES[data.stage]) {
        setProcessingStage(PROCESSING_STAGES[data.stage]);
      } else if (data.stage === 'transcribing') {
        setProcessingStage(data.detail || 'Transcribing…');
      }
      if (data.stage === 'ready') {
        setProcessing(false);
        setProcessingStage('');
        const updated = await refreshProject(id);
        setCurrentProject(updated);
        await loadCaptions(id);
        setLanguage(useEditorStore.getState().captionLanguage || '');
      }
      if (data.stage === 'failed') {
        setProcessing(false);
        setProcessingStage('');
        await refreshProject(id);
      }
    });
    return unsubscribe;
  }, [id]);

  // Fetch video metadata (fps) once the project is loaded
  useEffect(() => {
    if (!id) return;
    api.getVideoMetadata(id).then((meta) => {
      if (!meta) return;
      setRecommendedFps(meta.recommendedFps ?? 30);
      setFps(meta.recommendedFps ?? 30);
    }).catch(() => {});
  }, [id]);

  // Subscribe to render push events (mounted once; uses refs so we always see
  // the latest ids / flags without re-subscribing).
  useEffect(() => {
    const isForCurrentRender = (incomingRenderId) => {
      if (currentRenderIdRef.current) {
        return incomingRenderId === currentRenderIdRef.current;
      }
      return renderPendingRef.current;
    };
    const unsubProgress = api.onRenderProgress((data) => {
      if (!isForCurrentRender(data.renderId)) return;
      if (data.renderId && !currentRenderIdRef.current) {
        currentRenderIdRef.current = data.renderId;
        setCurrentRenderId(data.renderId);
      }
      const stage = data.stage === 'bundling' ? 'bundling' : 'rendering';
      const stageChanged = lastStageRef.current !== stage;
      lastStageRef.current = stage;
      setRenderState(stage);
      setRenderIndeterminate(stage === 'bundling' ? data.indeterminate !== false : false);
      setRenderLabel(typeof data.label === 'string' ? data.label : '');
      let nextPct = null;
      if (typeof data.percent === 'number' && Number.isFinite(data.percent)) {
        nextPct = Math.min(100, Math.max(0, Math.round(data.percent)));
      } else if (typeof data.progress === 'number' && Number.isFinite(data.progress)) {
        nextPct = Math.min(100, Math.max(0, Math.round(data.progress * 100)));
      }
      if (stageChanged && stage === 'rendering') {
        setRenderPercent(nextPct ?? 0);
      } else if (nextPct !== null && Number.isFinite(nextPct)) {
        setRenderPercent((prev) =>
          stage === 'rendering' && nextPct < prev ? prev : nextPct,
        );
      }
      if (
        stage === 'rendering' &&
        typeof data.renderedFrames === 'number' &&
        Number.isFinite(data.renderedFrames) &&
        typeof data.totalFrames === 'number' &&
        Number.isFinite(data.totalFrames) &&
        data.totalFrames > 0
      ) {
        setRenderFrameInfo({
          rendered: Math.max(0, Math.floor(data.renderedFrames)),
          total: Math.floor(data.totalFrames),
        });
      }
      if (stage === 'bundling') {
        setRenderFrameInfo(null);
      }
    });
    const unsubDone = api.onRenderDone((data) => {
      if (!isForCurrentRender(data.renderId)) return;
      renderPendingRef.current = false;
      setRenderState('done');
      setRenderPercent(100);
      setRenderIndeterminate(false);
      setRenderFrameInfo(null);
      setRenderOutputPath(data.outputPath);
    });
    const unsubFailed = api.onRenderFailed((data) => {
      if (!isForCurrentRender(data.renderId)) return;
      renderPendingRef.current = false;
      setRenderState(data.cancelled ? 'cancelled' : 'failed');
      setRenderError(data.error ?? 'Render failed');
      setRenderIndeterminate(false);
      setRenderFrameInfo(null);
    });
    return () => {
      unsubProgress();
      unsubDone();
      unsubFailed();
    };
  }, []);

  const project = currentProject;
  const isReady = project?.status === 'ready' || project?.status === 'done';
  const canStartProcess =
    project &&
    !['extracting', 'transcribing', 'cleaning', 'captioning'].includes(
      project.status,
    );

  const languageSelected = language.trim() !== '';
  const languageControlsDisabled =
    processing ||
    ['extracting', 'transcribing', 'cleaning', 'captioning'].includes(
      project?.status ?? '',
    );

  const handleVideoLanguageChange = (nextLanguage) => {
    setLanguage(nextLanguage);
    useEditorStore.setState({ captionLanguage: nextLanguage });
    if (nextLanguage) {
      localStorage.setItem('preferredLanguage', nextLanguage);
      api.setCaptionLanguage(id, nextLanguage).catch((err) => {
        console.error(err);
      });
    }
  };

  const handleProcess = async () => {
    if (!languageSelected) {
      window.alert('Select a video language before generating captions.');
      return;
    }
    if (isReady) {
      const ok = window.confirm(
        'Replace captions for this project? This cannot be undone.',
      );
      if (!ok) return;
    }
    setProcessing(true);
    setProcessingStage('Extracting audio…');
    updateProjectStatus(id, 'extracting');
    localStorage.setItem('preferredLanguage', language);
    localStorage.setItem('preferredModel', transcriptionModel);
    try {
      await api.startProcessing(id, language, transcriptionModel, selectedStyle);
    } catch (err) {
      setProcessing(false);
      console.error(err);
    }
  };

  const handleStyleChange = (nextStyle) => {
    setStyle(nextStyle);
    api.updateSettings({ defaultStyle: nextStyle }).catch((err) => {
      console.error(err);
    });
  };

  const handleStartRender = async () => {
    currentRenderIdRef.current = null;
    renderPendingRef.current = true;
    lastStageRef.current = null;
    setCurrentRenderId(null);
    setRenderState('bundling');
    setRenderPercent(0);
    setRenderIndeterminate(true);
    setRenderFrameInfo(null);
    setRenderLabel('Preparing export…');
    setRenderError(null);
    setRenderOutputPath(null);
    try {
      const { renderId } = await api.startRender(id, {
        fps,
        selectedStyle,
        customStyles: {
          ...DEFAULT_CAPTION_STYLES,
          ...captionCustomStylesForExport,
        },
        language,
        captionPosition: captionCustomStylesForExport.captionPosition ?? { x: 50, y: 85 },
        videoWidth: outputPixelSize.width,
        videoHeight: outputPixelSize.height,
      });
      currentRenderIdRef.current = renderId;
      setCurrentRenderId(renderId);
    } catch (err) {
      renderPendingRef.current = false;
      setRenderState('failed');
      setRenderError(err?.message ?? 'Failed to start render');
    }
  };

  const handleCancelRender = async () => {
    const activeId = currentRenderIdRef.current ?? currentRenderId;
    if (!activeId) return;
    renderPendingRef.current = false;
    await api.cancelRender(activeId).catch(() => {});
    setRenderState('cancelled');
    setRenderIndeterminate(false);
    setRenderFrameInfo(null);
  };

  const handleOpenInFinder = () => {
    if (renderOutputPath) api.showItemInFolder(renderOutputPath);
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (playing) {
      videoRef.current.pause();
    } else {
      videoRef.current.play();
    }
    setPlaying(!playing);
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0a0a0a] text-white overflow-hidden">
      <GoogleFontsLink fontFamilyId={captionFontId} />
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-3 border-b border-white/10 bg-[#0f0f0f] flex-shrink-0">
        <Button variant="ghost" size="icon" onClick={() => navigate('/')}>
          <ArrowLeft className="w-4 h-4 text-white/60" />
        </Button>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <h1 className="text-white font-medium text-sm truncate">{project?.name || '…'}</h1>
          {project?.status && (
            <Badge variant={isReady ? 'success' : project.status === 'failed' ? 'destructive' : 'warning'} className="text-xs">
              {project.status}
            </Badge>
          )}
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden min-h-0">
        {/* Left: captions panel */}
        <div className="w-[min(22rem,32vw)] flex-shrink-0 border-r border-white/10 flex min-h-0 flex-col overflow-hidden">
          <div className="shrink-0 border-b border-white/10 px-4 py-3">
            <p className="text-white/60 text-xs font-medium uppercase tracking-wider">Captions</p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2">
            <CaptionEditor
              language={language}
              currentTime={currentTime}
              videoDuration={project?.duration ?? 0}
              onSeek={(seconds) => {
                if (!videoRef.current) return;
                const next = Math.max(0, seconds);
                videoRef.current.currentTime = next;
                setCurrentTime(next);
              }}
            />
          </div>
        </div>

        {/* Center: video preview */}
        <div className="flex-1 flex flex-col items-center justify-center bg-gradient-to-b from-black/40 to-black/10 gap-6 p-8 relative min-h-0">
          {project?.videoPath ? (
            <div
              className="relative flex max-h-full max-w-full items-center justify-center"
              style={{ maxHeight: 'min(72vh, calc(100vh - 180px))' }}
            >
              <div
                className="relative overflow-hidden rounded-xl shadow-2xl shadow-black/50"
                style={{
                  maxHeight: 'min(72vh, calc(100vh - 200px))',
                  maxWidth: '100%',
                  aspectRatio: `${outputPixelSize.width} / ${outputPixelSize.height}`,
                }}
              >
                <video
                  ref={videoRef}
                  src={fileUrlFromPath(project.videoPath)}
                  className="block h-full w-full object-contain"
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    if (v.videoWidth > 0 && v.videoHeight > 0) {
                      setVideoIntrinsicSize({ w: v.videoWidth, h: v.videoHeight });
                    }
                  }}
                  onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime || 0)}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                />
                {isReady && (
                  <CaptionPreview
                    captions={captions}
                    currentTime={currentTime}
                    style={selectedStyle}
                    language={language}
                    outputFrameWidth={outputPixelSize.width}
                    outputFrameHeight={outputPixelSize.height}
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center text-white/20">No video loaded</div>
          )}

          {project?.videoPath && (
            <Button variant="ghost" size="icon" onClick={togglePlay} className="absolute bottom-8">
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </Button>
          )}

          {/* Processing overlay */}
          {processing && (
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center gap-4 rounded-xl">
              <Loader2 className="w-10 h-10 text-violet-400 animate-spin" />
              <p className="text-white font-medium">{processingStage}</p>
            </div>
          )}
        </div>

        {/* Right: style + actions */}
        <div className="flex w-[min(22rem,32vw)] shrink-0 flex-col overflow-hidden border-l border-white/10 min-h-0">
          <div className="shrink-0 border-b border-white/10 px-4 py-3">
            <p className="text-white/60 text-xs font-medium uppercase tracking-wider">Look &amp; captions</p>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-3 py-3">
            {project && (
              <div className="shrink-0 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <label className="flex items-center gap-1.5 text-white/50 text-xs font-medium mb-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  Video language
                </label>
                <select
                  value={language}
                  onChange={(e) => handleVideoLanguageChange(e.target.value)}
                  disabled={languageControlsDisabled}
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white text-sm focus:outline-none focus:border-violet-500 transition-colors disabled:opacity-40 appearance-none cursor-pointer"
                >
                  <option value="" disabled className="bg-[#1a1a1a] text-white/60">
                    Select language…
                  </option>
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code} className="bg-[#1a1a1a] text-white">
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {project?.videoPath && (
              <div className="shrink-0 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <label className="flex items-center gap-1.5 text-white/50 text-xs font-medium mb-1.5">
                  <Film className="h-3.5 w-3.5" />
                  Export frame
                </label>
                <select
                  value={outputAspectPresetId}
                  onChange={(e) => setOutputAspectPresetId(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#0a0a0a] px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500 transition-colors cursor-pointer appearance-none"
                >
                  {OUTPUT_ASPECT_PRESETS.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#1a1a1a] text-white">
                      {p.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[10px] text-white/35 leading-snug">
                  Preview and MP4 use this canvas; Match video follows your file. Captions scale to the frame.
                </p>
              </div>
            )}
            <div
              className={cn(
                'flex flex-col overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]',
                activeLookPanel === 'style' ? 'min-h-0 flex-1' : 'shrink-0',
              )}
            >
              <button
                type="button"
                aria-expanded={activeLookPanel === 'style'}
                onClick={() => toggleLookPanel('style')}
                className="flex w-full shrink-0 items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
              >
                <span className="text-xs font-semibold tracking-wide text-white/80">Caption style</span>
                {activeLookPanel === 'style' ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-white/45" />
                ) : (
                  <ChevronClosed className="h-4 w-4 shrink-0 text-white/45" />
                )}
              </button>
              {activeLookPanel === 'style' && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain border-t border-white/10 px-2 py-2 [scrollbar-width:thin]">
                  <StylePicker value={selectedStyle} onChange={handleStyleChange} />
                </div>
              )}
            </div>

            <div
              className={cn(
                'flex flex-col overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]',
                activeLookPanel === 'customize' ? 'min-h-0 flex-1' : 'shrink-0',
              )}
            >
              <button
                type="button"
                aria-expanded={activeLookPanel === 'customize'}
                onClick={() => toggleLookPanel('customize')}
                className="flex w-full shrink-0 items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
              >
                <span className="text-xs font-semibold tracking-wide text-white/80">Customize</span>
                {activeLookPanel === 'customize' ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-white/45" />
                ) : (
                  <ChevronClosed className="h-4 w-4 shrink-0 text-white/45" />
                )}
              </button>
              {activeLookPanel === 'customize' && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain border-t border-white/10 px-2 py-2 [scrollbar-width:thin]">
                  <CaptionStyleControls />
                </div>
              )}
            </div>

            {canStartProcess && (
              <div
                className={cn(
                  'flex flex-col overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]',
                  activeLookPanel === 'translate' ? 'min-h-0 flex-1' : 'shrink-0',
                )}
              >
                <button
                  type="button"
                  aria-expanded={activeLookPanel === 'translate'}
                  onClick={() => toggleLookPanel('translate')}
                  className="flex w-full shrink-0 items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
                >
                  <span className="text-xs font-semibold tracking-wide text-white/80">
                    Video translate &amp; transcription
                  </span>
                  {activeLookPanel === 'translate' ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-white/45" />
                  ) : (
                    <ChevronClosed className="h-4 w-4 shrink-0 text-white/45" />
                  )}
                </button>
                {activeLookPanel === 'translate' && (
                  <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain border-t border-white/10 px-2 py-2 [scrollbar-width:thin]">
                    <div>
                      <label className="flex items-center gap-1.5 text-white/50 text-xs font-medium mb-1.5">
                        Transcription model
                      </label>
                      <select
                        value={transcriptionModel}
                        onChange={(e) => {
                          setTranscriptionModel(e.target.value);
                          localStorage.setItem('preferredModel', e.target.value);
                        }}
                        disabled={languageControlsDisabled}
                        className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white text-sm focus:outline-none focus:border-violet-500 transition-colors disabled:opacity-40 appearance-none cursor-pointer"
                      >
                        {TRANSCRIPTION_MODELS.map((model) => (
                          <option
                            key={model.value}
                            value={model.value}
                            className="bg-[#1a1a1a] text-white"
                          >
                            {model.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="p-5 border-t border-white/10 space-y-3">
            {/* Export / Render panel */}
            {isReady && (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
                <div className="flex items-center gap-2 px-3 py-2.5 border-b border-white/10">
                  <Film className="w-3.5 h-3.5 text-violet-400" />
                  <span className="text-xs font-semibold tracking-wide text-white/80">Export video</span>
                </div>

                <div className="px-3 py-2.5 space-y-2.5">
                  {/* FPS selector */}
                  <div>
                    <label className="text-white/50 text-xs font-medium mb-1.5 block">Frame rate</label>
                    <div className="flex gap-2">
                      {[30, 60].map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setFps(f)}
                          disabled={renderState === 'bundling' || renderState === 'rendering'}
                          className={cn(
                            'flex-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40',
                            fps === f
                              ? 'border-violet-500 bg-violet-500/20 text-violet-300'
                              : 'border-white/10 bg-white/5 text-white/60 hover:bg-white/10',
                          )}
                        >
                          {f} fps
                          {f === recommendedFps && (
                            <span className="ml-1 text-[10px] text-violet-400/80">(rec.)</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Progress bar */}
                  {(renderState === 'bundling' || renderState === 'rendering') && (() => {
                    const safePercent = Number.isFinite(renderPercent)
                      ? Math.min(100, Math.max(0, renderPercent))
                      : 0;
                    const showNumeric = !renderIndeterminate;
                    return (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-white/70 text-xs truncate min-w-0 flex items-center gap-1.5">
                            <Loader2 className="w-3 h-3 text-violet-400 animate-spin shrink-0" />
                            <span className="truncate">{renderLabel || (renderState === 'bundling' ? 'Preparing export…' : 'Rendering…')}</span>
                          </p>
                          <div className="flex items-center gap-2 shrink-0">
                            {showNumeric && (
                              <span className="text-white/60 text-xs tabular-nums">
                                {safePercent}%
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={handleCancelRender}
                              className="text-white/40 hover:text-white/70 transition-colors"
                              title="Cancel render"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          {renderIndeterminate ? (
                            <div
                              className="export-indeterminate-fill absolute left-0 top-0 h-full rounded-full bg-violet-500"
                              aria-hidden
                            />
                          ) : (
                            <div
                              className="h-full rounded-full bg-violet-500 transition-[width] duration-200 ease-out"
                              style={{ width: `${safePercent}%` }}
                            />
                          )}
                        </div>
                        {renderState === 'rendering' &&
                          renderFrameInfo &&
                          Number.isFinite(renderFrameInfo.total) &&
                          renderFrameInfo.total > 0 && (
                          <p className="text-white/30 text-[10px] text-right tabular-nums">
                            Frame{' '}
                            {Math.min(
                              Number.isFinite(renderFrameInfo.rendered)
                                ? renderFrameInfo.rendered
                                : 0,
                              renderFrameInfo.total,
                            )}{' '}
                            / {renderFrameInfo.total}
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  {/* Done state */}
                  {renderState === 'done' && (
                    <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-3 py-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <p className="text-emerald-400 text-xs flex-1 truncate">Export complete</p>
                      <button
                        type="button"
                        onClick={handleOpenInFinder}
                        className="shrink-0 text-emerald-400/70 hover:text-emerald-300 transition-colors"
                        title="Show in Finder"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Error state */}
                  {(renderState === 'failed' || renderState === 'cancelled') && (
                    <div className="flex items-start gap-2 rounded-lg bg-red-500/10 border border-red-500/20 px-3 py-2">
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      <p className="text-red-400 text-xs">
                        {renderState === 'cancelled' ? 'Render cancelled' : (renderError ?? 'Render failed')}
                      </p>
                    </div>
                  )}

                  {/* Export button */}
                  {(renderState === 'idle' || renderState === 'done' || renderState === 'failed' || renderState === 'cancelled') && (
                    <Button
                      onClick={handleStartRender}
                      className="w-full bg-violet-600 hover:bg-violet-700 text-white"
                    >
                      <Download className="w-4 h-4" />
                      {renderState === 'done' ? 'Export again' : 'Export video'}
                    </Button>
                  )}
                </div>
              </div>
            )}

            {canStartProcess && (
              <Button
                onClick={handleProcess}
                disabled={processing || !languageSelected}
                variant={isReady ? 'outline' : 'default'}
                className={
                  isReady
                    ? 'w-full border-white/20 text-white hover:bg-white/10'
                    : 'w-full bg-violet-600 hover:bg-violet-700 text-white'
                }
              >
                {processing ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Processing…</>
                ) : isReady ? (
                  <><RefreshCw className="w-4 h-4" /> Regenerate captions</>
                ) : (
                  <><Wand2 className="w-4 h-4" /> Process video</>
                )}
              </Button>
            )}
            {project?.status === 'failed' && project.errorMessage && (
              <div className="mt-3 flex gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/20">
                <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                <p className="text-red-400 text-xs">{project.errorMessage}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
