import type { Profile, Recommendation, Report } from "../../lib/api";
import type { JobStatus } from "../../lib/api";
import type { ParsedDataset } from "../../lib/csv";

export type StudioSectionId =
  | "dashboard"
  | "new"
  | "upload"
  | "datasets"
  | "experiments"
  | "agent"
  | "leaderboard"
  | "results"
  | "explorer"
  | "predictions"
  | "history"
  | "models"
  | "exports"
  | "about"
  | "docs"
  | "settings";

export interface StudioNavItem {
  id: StudioSectionId;
  label: string;
  href: string;
  group: "Workspace" | "Intelligence" | "Management" | "Resources";
  shortcut?: string;
}

export const STUDIO_NAV_ITEMS: StudioNavItem[] = [
  // Workspace
  { id: "dashboard", label: "Dashboard", href: "/studio", group: "Workspace", shortcut: "G D" },
  { id: "new", label: "New Experiment", href: "/studio/new", group: "Workspace", shortcut: "G N" },
  { id: "upload", label: "Upload Dataset", href: "/studio/upload", group: "Workspace", shortcut: "G U" },
  { id: "datasets", label: "Datasets", href: "/studio/datasets", group: "Workspace" },
  // Intelligence
  { id: "agent", label: "AI Agent", href: "/studio/agent", group: "Intelligence" },
  { id: "leaderboard", label: "Model Leaderboard", href: "/studio/leaderboard", group: "Intelligence" },
  { id: "results", label: "Model Explorer", href: "/studio/results", group: "Intelligence", shortcut: "G R" },
  { id: "predictions", label: "Predictions", href: "/studio/predictions", group: "Intelligence", shortcut: "G P" },
  // Management
  { id: "history", label: "Experiment History", href: "/studio/history", group: "Management", shortcut: "G H" },
  { id: "models", label: "Model Library", href: "/studio/models", group: "Management" },
  { id: "exports", label: "Exports", href: "/studio/exports", group: "Management" },
  // Resources
  { id: "about", label: "About the Tool", href: "/studio/about", group: "Resources" },
  { id: "docs", label: "Documentation", href: "/studio/docs", group: "Resources" },
  { id: "settings", label: "Settings", href: "/studio/settings", group: "Resources" },
];

export const VALID_STUDIO_SECTIONS = new Set<string>([
  ...STUDIO_NAV_ITEMS.map((item) => item.id),
  "explorer",
]);

export interface StudioSessionDataset {
  file?: File;
  root?: string;
  profile?: Profile;
  parsed?: ParsedDataset;
  target: string;
  task: "auto" | "classification" | "regression";
  suggestion?: Recommendation;
  uploadProgress: number;
}

export interface StudioPreferences {
  defaultBudget: "quick" | "balanced" | "thorough";
  defaultCostWeight: number;
}

export type NavigateStudioFn = (section: StudioSectionId, runId?: string) => void;

export interface StudioSharedProps {
  history: Report[];
  historyLoaded: boolean;
  historyError?: string;
  activeReport?: Report;
  comparison: Report[];
  pending: string;
  dataset: StudioSessionDataset;
  onNavigate: NavigateStudioFn;
  onSelectReport: (report: Report, dest?: StudioSectionId) => void;
  onLoadSample: (kind: "classification" | "regression") => Promise<void>;
  onRetryHistory?: () => void;
  activeJob?: JobStatus;
  onCancelJob?: () => Promise<void>;
}
