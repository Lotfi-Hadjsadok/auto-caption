import React from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Editor from './pages/Editor';
import Export from './pages/Export';
import Settings from './pages/Settings';
import { cn } from './lib/utils';

/** Top inset for macOS title bar / traffic lights; horizontal layout stays full width. */
const MAC_WINDOW_TOP_SAFE = 'pt-[32px] box-border';

export default function App() {
  const isMac = typeof window !== 'undefined' && window.api?.platform === 'darwin';

  return (
    <div
      className={cn(
        'h-screen w-full overflow-hidden bg-[#0a0a0a]',
        isMac && MAC_WINDOW_TOP_SAFE,
      )}
    >
      <HashRouter>
        <div className="h-full min-h-0">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/editor/:id" element={<Editor />} />
            <Route path="/export/:id" element={<Export />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </div>
      </HashRouter>
    </div>
  );
}
