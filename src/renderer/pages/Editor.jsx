import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Play, Pause, Wand2, Loader2, AlertCircle, ChevronRight, RefreshCw, Globe,
  ChevronDown, ChevronRight as ChevronClosed,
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
  } = useEditorStore();
  const [processing, setProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState('');
  const [language, setLanguage] = useState('');
  const [transcriptionModel, setTranscriptionModel] = useState(
    () => localStorage.getItem('preferredModel') || 'deepgram'
  );
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef(null);
  const captionFontId = useEditorStore((s) => s.captionCustomStyles.fontFamily);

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

  const project = currentProject;
  const isReady = project?.status === 'ready' || project?.status === 'done';
  const canStartProcess =
    project &&
    !['extracting', 'transcribing', 'cleaning', 'captioning', 'rendering'].includes(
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
        'Replace captions and remove exported videos for this project? This cannot be undone.',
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
        {isReady && (
          <Button
            onClick={() => navigate(`/export/${id}`)}
            className="bg-violet-600 hover:bg-violet-700 text-white text-sm"
          >
            Export video
            <ChevronRight className="w-4 h-4" />
          </Button>
        )}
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
            <div className="relative max-h-full max-w-full flex items-center justify-center" style={{ maxHeight: 'min(72vh, calc(100vh - 180px))' }}>
              <video
                ref={videoRef}
                src={fileUrlFromPath(project.videoPath)}
                className="max-h-full max-w-full rounded-xl object-contain shadow-2xl shadow-black/50 min-h-[280px] min-w-[200px]"
                style={{ maxHeight: 'min(72vh, calc(100vh - 200px))' }}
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
                />
              )}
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
            {isReady && (
              <Button
                onClick={() => navigate(`/export/${id}`)}
                className="w-full bg-violet-600 hover:bg-violet-700 text-white"
              >
                Render & Export
                <ChevronRight className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
