/**
 * Lazy-loaded workspace components extracted from App.tsx (PKG-06).
 * Audit A-023: each page is its own chunk, loaded the first time it is opened.
 */

import { lazy } from 'react';

export const TeamWorkspace = lazy(() => import('../workspaces/TeamWorkspace'));
export const OutfitWorkspace = lazy(() => import('../workspaces/OutfitWorkspace'));
export const ImportWorkspace = lazy(() => import('../workspaces/ImportWorkspace'));
export const EditWorkspace = lazy(() => import('../workspaces/EditWorkspace'));
export const AssetLibraryWorkspace = lazy(() => import('../workspaces/AssetLibraryWorkspace'));
export const DesignWorkspace = lazy(() => import('../workspaces/DesignWorkspace'));
export const ImageGenerationWorkspace = lazy(() => import('../workspaces/ImageGenerationWorkspace'));
export const VideoGenerationWorkspace = lazy(() => import('../workspaces/VideoGenerationWorkspace'));
export const NodeWorkspace = lazy(() => import('../workspaces/NodeWorkspace'));
export const SetDesignWorkspace = lazy(() => import('../workspaces/SetDesignWorkspace'));
export const SceneMapWorkspace = lazy(() => import('../workspaces/SceneMapWorkspace'));
export const WorldGenerationWorkspace = lazy(() => import('../workspaces/WorldGenerationWorkspace'));
export const UpscaleWorkspace = lazy(() => import('../workspaces/UpscaleWorkspace'));
export const PhotoWorkspace = lazy(() => import('../workspaces/PhotoWorkspace'));
export const PrevisWorkspace = lazy(() => import('../workspaces/PrevisWorkspace'));
export const SoundWorkspace = lazy(() => import('../workspaces/SoundWorkspace'));
export const TrimWorkspace = lazy(() => import('../workspaces/TrimWorkspace'));
export const PostWorkspace = lazy(() => import('../workspaces/GradingWorkspace'));
export const ExportWorkspace = lazy(() => import('../workspaces/ExportWorkspace'));
export const ScriptWorkspace = lazy(() => import('../workspaces/ScriptWorkspace'));
export const AvatarWorkspace = lazy(() => import('../workspaces/AvatarWorkspace'));
export const AnalysisWorkspace = lazy(() => import('../workspaces/AnalysisWorkspace'));
export const ReviewWorkspace = lazy(() => import('../workspaces/ReviewWorkspace'));
export const RequestsWorkspace = lazy(() => import('../workspaces/RequestsWorkspace'));
export const RunsWorkspace = lazy(() => import('../workspaces/RunsWorkspace'));
export const CompositingWorkspace = lazy(() => import('../workspaces/CompositingWorkspace'));
export const DashboardWorkspace = lazy(() => import('../workspaces/DashboardWorkspace'));
export const ProjectsTableView = lazy(() => import('../workspaces/ProjectsTableView'));
export const DistributionWorkspace = lazy(() => import('../workspaces/DistributionWorkspace'));
export const MoodboardWorkspace = lazy(() => import('../workspaces/MoodboardWorkspace'));
export const BrandKitWorkspace = lazy(() => import('../workspaces/BrandKitWorkspace'));
export const NotebookLMWorkspace = lazy(() => import('../workspaces/NotebookLMWorkspace'));
export const ScriptFlowWorkspace = lazy(() => import('../workspaces/ScriptFlowWorkspace'));
export const ScriptCueTimelineWorkspace = lazy(() => import('../workspaces/ScriptCueTimelineWorkspace'));
export const ChoreographySketchbookWorkspace = lazy(() => import('../workspaces/ChoreographySketchbookWorkspace'));
export const AuteurScriptStudioWorkspace = lazy(() => import('../workspaces/AuteurScriptStudioWorkspace'));
export const ShotTakeManagerWorkspace = lazy(() => import('../workspaces/ShotTakeManagerWorkspace'));
export const VoiceStudioWorkspace = lazy(() => import('../workspaces/VoiceStudioWorkspace'));
export const BulkQueueWorkspace = lazy(() => import('../workspaces/BulkQueueWorkspace'));
export const MicrodramaWorkspace = lazy(() => import('../workspaces/MicrodramaWorkspace'));
export const SeriesWorkspace = lazy(() => import('../workspaces/SeriesWorkspace'));
export const PluginsWorkspace = lazy(() => import('../workspaces/PluginsWorkspace'));
export const GuideWorkspace = lazy(() => import('../workspaces/GuideWorkspace'));
export const ChangelogWorkspace = lazy(() => import('../workspaces/ChangelogWorkspace'));
export const ErrorLogWorkspace = lazy(() => import('../workspaces/ErrorLogWorkspace'));
export const McpWorkspace = lazy(() => import('../workspaces/McpWorkspace'));
export const DesignSystemWorkspace = lazy(() => import('../workspaces/DesignSystemWorkspace'));
export const ProjectHubWorkspace = lazy(() => import('../workspaces/ProjectHubWorkspace'));
