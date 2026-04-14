import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Save, Sparkles } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { api } from '../lib/api';

const defaultSettings = {
  deepgramApiKey: null,
  openaiApiKey: null,
  geminiApiKey: null,
  defaultStyle: 'tiktok',
  outputDir: null,
  useSystemChromeForRender: false,
  chromeExecutablePath: null,
};

export default function Settings() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [showKey, setShowKey] = useState(false);
  const [showOpenAiKey, setShowOpenAiKey] = useState(false);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    api
      .getSettings()
      .then(setSettings)
      .catch((err) => {
        setLoadError(err?.message || 'Could not load settings');
        setSettings(defaultSettings);
      });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaveSuccess(false);
    const form = e.currentTarget;
    const formData = new FormData(form);
    const keyOrNull = (name) => {
      const value = (formData.get(name) || '').toString().trim();
      return value || null;
    };
    const data = {
      deepgramApiKey: keyOrNull('deepgramApiKey'),
      openaiApiKey: keyOrNull('openaiApiKey'),
      geminiApiKey: keyOrNull('geminiApiKey'),
      defaultStyle: formData.get('defaultStyle'),
      outputDir: formData.get('outputDir') || undefined,
      useSystemChromeForRender: formData.has('useSystemChromeForRender'),
      chromeExecutablePath:
        (formData.get('chromeExecutablePath') || '').toString().trim() ||
        undefined,
    };
    try {
      const updated = await api.updateSettings(data);
      setSettings(updated);
      setSaveSuccess(true);
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return (
      <div className="flex items-center justify-center h-full min-h-0 bg-[#0a0a0a]">
        <div className="text-white/30 text-sm animate-pulse">Loading settings…</div>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-[#0a0a0a] text-white">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-white/10 bg-[#0f0f0f] sticky top-0 z-10">
        <Button variant="ghost" size="icon" onClick={() => navigate('/')}>
          <ArrowLeft className="w-4 h-4 text-white/60" />
        </Button>
        <h1 className="text-white font-medium text-sm">Settings</h1>
      </div>

      <div className="max-w-lg mx-auto px-6 py-8 pb-16">
        {loadError && (
          <p className="text-amber-400/90 text-sm mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
            {loadError} — showing defaults. You can still edit and save.
          </p>
        )}
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <Tabs defaultValue="ai" className="w-full">
            <TabsList className="grid w-full grid-cols-3 gap-0.5">
              <TabsTrigger value="ai">AI</TabsTrigger>
              <TabsTrigger value="defaults">Defaults</TabsTrigger>
              <TabsTrigger value="render">Render</TabsTrigger>
            </TabsList>

            <TabsContent value="ai" forceMount className="data-[state=inactive]:hidden">
              <div className="flex flex-col gap-4">
                <div>
                  <label className="text-white/60 text-sm block mb-1.5">Deepgram API Key</label>
                  <div className="relative">
                    <input
                      name="deepgramApiKey"
                      type={showKey ? 'text' : 'password'}
                      defaultValue={settings.deepgramApiKey || ''}
                      placeholder="Your Deepgram API key"
                      className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 pr-10 text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-violet-500 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey(!showKey)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70"
                    >
                      {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-white/30 text-xs mt-1">
                    Required for speech-to-text (Deepgram Nova). Caption timing uses transcript words only.
                  </p>
                </div>

                <div>
                  <label className="text-white/60 text-sm block mb-1.5">OpenAI API Key</label>
                  <div className="relative">
                    <input
                      name="openaiApiKey"
                      type={showOpenAiKey ? 'text' : 'password'}
                      defaultValue={settings.openaiApiKey || ''}
                      placeholder="Your OpenAI API key"
                      className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 pr-10 text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-violet-500 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOpenAiKey(!showOpenAiKey)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70"
                    >
                      {showOpenAiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-white/30 text-xs mt-1">
                    Required when you pick OpenAI Whisper in the editor.
                  </p>
                </div>

                <div>
                  <label className="text-white/60 text-sm block mb-1.5 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                    Gemini API Key
                    <span className="text-white/30 text-xs font-normal ml-1">(optional)</span>
                  </label>
                  <div className="relative">
                    <input
                      name="geminiApiKey"
                      type={showGeminiKey ? 'text' : 'password'}
                      defaultValue={settings.geminiApiKey || ''}
                      placeholder="Your Gemini API key"
                      className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 pr-10 text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-violet-500 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGeminiKey(!showGeminiKey)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70"
                    >
                      {showGeminiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-white/30 text-xs mt-1">
                    When set, Gemini Flash cleans transcription errors after Deepgram — great for Darija, mixed-language, or noisy audio.
                  </p>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="defaults" forceMount className="data-[state=inactive]:hidden">
              <div className="flex flex-col gap-4">
                <div>
                  <label className="text-white/60 text-sm block mb-1.5">Default caption style</label>
                  <select
                    name="defaultStyle"
                    defaultValue={settings.defaultStyle || 'tiktok'}
                    className="w-full rounded-lg border border-white/10 bg-[#0a0a0a] px-3 py-2 text-white text-sm focus:outline-none focus:border-violet-500 transition-colors"
                  >
                    <option value="tiktok">Viral (TikTok)</option>
                    <option value="podcast">Subtitle (Podcast)</option>
                    <option value="bold">Bold</option>
                    <option value="neon">Neon</option>
                    <option value="meme">Meme</option>
                  </select>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="render" forceMount className="data-[state=inactive]:hidden">
              <div className="flex flex-col gap-4">
                {settings.envBrowserOverride && (
                  <p className="text-amber-400/90 text-xs rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
                    <span className="font-medium">REMOTION_BROWSER_EXECUTABLE</span> (or{' '}
                    <span className="font-medium">AUTO_CAPTIONS_BROWSER</span>) is set — it overrides the options below.
                  </p>
                )}
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    name="useSystemChromeForRender"
                    defaultChecked={Boolean(settings.useSystemChromeForRender)}
                    className="mt-1 rounded border-white/20"
                  />
                  <span>
                    <span className="text-white text-sm font-medium">
                      Use an installed Chromium-based browser
                    </span>
                    <span className="text-white/40 text-xs block mt-1">
                      Chrome, Microsoft Edge, Brave, or Chromium — first match on this machine. Safari and Firefox are not supported by Remotion.
                    </span>
                  </span>
                </label>
                <p className="text-white/35 text-xs -mt-2 pl-7">
                  Detected:{' '}
                  <span className="font-mono text-white/55 break-all">
                    {settings.detectedChromePath || 'none'}
                  </span>
                </p>
                <div>
                  <label className="text-white/60 text-sm block mb-1.5">
                    Or custom browser executable path
                  </label>
                  <div className="flex gap-2">
                    <input
                      name="chromeExecutablePath"
                      type="text"
                      defaultValue={settings.chromeExecutablePath || ''}
                      placeholder="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
                      className="flex-1 min-w-0 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-violet-500 transition-colors"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0 border-white/20 text-white/80"
                      onClick={async () => {
                        const p = await api.selectChromeExecutable();
                        if (!p) return;
                        const form = document.querySelector('form');
                        const input = form?.querySelector('[name="chromeExecutablePath"]');
                        if (input) input.value = p;
                      }}
                    >
                      Browse…
                    </Button>
                  </div>
                  <p className="text-white/30 text-xs mt-1">
                    Leave empty to use the toggle above, or Remotion&apos;s downloaded Chrome Headless Shell when both are off.
                  </p>
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex items-center gap-3 flex-wrap">
            <Button
              type="submit"
              disabled={saving}
              className="bg-violet-600 hover:bg-violet-700 text-white"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving…' : 'Save settings'}
            </Button>
            {saveSuccess && <span className="text-green-400 text-sm">Settings saved!</span>}
          </div>
        </form>
      </div>
    </div>
  );
}
