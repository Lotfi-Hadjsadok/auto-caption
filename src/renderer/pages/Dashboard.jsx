import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Film, Trash2, Clock, CheckCircle, AlertCircle, Loader2, Settings } from 'lucide-react';
import { useProjectStore } from '../store/useProjectStore';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import VideoDropzone from '../components/VideoDropzone';
import { cn } from '../lib/utils';
import { fileUrlFromPath } from '../lib/api';

const STATUS_CONFIG = {
  idle: { label: 'Ready to process', variant: 'secondary', icon: Clock },
  extracting: { label: 'Extracting audio', variant: 'warning', icon: Loader2 },
  transcribing: { label: 'Transcribing', variant: 'warning', icon: Loader2 },
  captioning: { label: 'Building captions', variant: 'warning', icon: Loader2 },
  ready: { label: 'Ready to render', variant: 'success', icon: CheckCircle },
  rendering: { label: 'Rendering', variant: 'warning', icon: Loader2 },
  done: { label: 'Done', variant: 'success', icon: CheckCircle },
  failed: { label: 'Failed', variant: 'destructive', icon: AlertCircle },
};

function ProjectCard({ project, onDelete, onClick }) {
  const config = STATUS_CONFIG[project.status] || STATUS_CONFIG.idle;
  const Icon = config.icon;
  const isProcessing = ['extracting', 'transcribing', 'captioning', 'rendering'].includes(project.status);

  return (
    <div
      className="group relative rounded-2xl border border-white/10 bg-white/5 overflow-hidden cursor-pointer hover:border-white/20 hover:bg-white/8 transition-all duration-200"
      onClick={onClick}
    >
      <div className="aspect-video bg-black/40 flex items-center justify-center overflow-hidden">
        {project.thumbnailPath ? (
          <img
            src={fileUrlFromPath(project.thumbnailPath)}
            alt={project.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <Film className="w-10 h-10 text-white/20" />
        )}
      </div>

      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-white font-medium text-sm truncate flex-1">{project.name}</p>
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(project.id); }}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md hover:bg-red-500/20 text-white/40 hover:text-red-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2 mt-2">
          <Badge variant={config.variant} className="flex items-center gap-1">
            <Icon className={cn('w-3 h-3', isProcessing && 'animate-spin')} />
            {config.label}
          </Badge>
          {project.duration && (
            <span className="text-white/30 text-xs">{formatDuration(project.duration)}</span>
          )}
        </div>

        {project.errorMessage && (
          <p className="text-red-400/80 text-xs mt-2 truncate">{project.errorMessage}</p>
        )}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { projects, loading, fetchProjects, createProject, deleteProject, updateProjectStatus } = useProjectStore();
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    fetchProjects();

    const off = window.api?.onProgress?.((data) => {
      updateProjectStatus(
        data.projectId,
        data.stage === 'ready' ? 'ready' : data.stage === 'failed' ? 'failed' : data.stage,
      );
    });
    return typeof off === 'function' ? off : () => {};
  }, []);

  const handleVideoSelected = async (videoPath) => {
    const name = projectName || videoPath.split('/').pop().replace(/\.[^.]+$/, '');
    setCreating(true);
    try {
      const project = await createProject(name, videoPath);
      setShowNewDialog(false);
      setProjectName('');
      navigate(`/editor/${project.id}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-[#0a0a0a] text-white">
      <div className="flex items-center justify-between px-6 pt-10 pb-6 max-w-6xl mx-auto">
        <div>
          <h1 className="text-2xl font-bold text-white">Auto Captions</h1>
          <p className="text-white/40 text-sm mt-0.5">AI-powered viral captioned videos</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate('/settings')}>
            <Settings className="w-5 h-5 text-white/60" />
          </Button>
          <Button onClick={() => setShowNewDialog(true)} className="bg-violet-600 hover:bg-violet-700 text-white">
            <Plus className="w-4 h-4" />
            New project
          </Button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 pb-10">
        {loading && !projects.length ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-8 h-8 text-white/30 animate-spin" />
          </div>
        ) : !projects.length ? (
          <div className="flex flex-col items-center justify-center py-24 gap-6">
            <div className="flex items-center justify-center w-20 h-20 rounded-2xl bg-white/5">
              <Film className="w-10 h-10 text-white/20" />
            </div>
            <div className="text-center">
              <p className="text-white/60 font-medium">No projects yet</p>
              <p className="text-white/30 text-sm mt-1">Import a video to get started</p>
            </div>
            <Button onClick={() => setShowNewDialog(true)} className="bg-violet-600 hover:bg-violet-700 text-white">
              <Plus className="w-4 h-4" />
              Create your first project
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {projects.map(project => (
              <ProjectCard
                key={project.id}
                project={project}
                onDelete={deleteProject}
                onClick={() => navigate(`/editor/${project.id}`)}
              />
            ))}
          </div>
        )}
      </div>

      <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div>
              <label className="text-white/60 text-sm block mb-1.5">Project name (optional)</label>
              <input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="My awesome video"
                className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-violet-500 transition-colors"
              />
            </div>
            {creating ? (
              <div className="flex items-center justify-center py-8 gap-3">
                <Loader2 className="w-5 h-5 text-violet-400 animate-spin" />
                <span className="text-white/60 text-sm">Copying video…</span>
              </div>
            ) : (
              <VideoDropzone onVideoSelected={handleVideoSelected} />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
