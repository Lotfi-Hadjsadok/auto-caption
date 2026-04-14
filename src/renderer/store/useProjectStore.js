import { create } from "zustand";
import { api } from "../lib/api";

export const useProjectStore = create((set, get) => ({
  projects: [],
  currentProject: null,
  loading: false,

  fetchProjects: async () => {
    set({ loading: true });
    try {
      const projects = await api.getProjects();
      set({ projects, loading: false });
    } catch {
      set({ projects: [], loading: false });
    }
  },

  createProject: async (name, videoPath) => {
    const project = await api.createProject(name, videoPath);
    set((state) => ({ projects: [project, ...state.projects] }));
    return project;
  },

  deleteProject: async (id) => {
    await api.deleteProject(id);
    set((state) => ({ projects: state.projects.filter((p) => p.id !== id) }));
  },

  setCurrentProject: (project) => set({ currentProject: project }),

  updateProjectStatus: (id, status, errorMessage = null) => {
    set((state) => ({
      projects: state.projects.map((p) =>
        p.id === id ? { ...p, status, errorMessage } : p,
      ),
      currentProject:
        state.currentProject?.id === id
          ? { ...state.currentProject, status, errorMessage }
          : state.currentProject,
    }));
  },

  refreshProject: async (id) => {
    const project = await api.getProject(id);
    set((state) => ({
      projects: state.projects.map((p) => (p.id === id ? project : p)),
      currentProject:
        state.currentProject?.id === id ? project : state.currentProject,
    }));
    return project;
  },
}));
