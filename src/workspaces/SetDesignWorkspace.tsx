import React from 'react';
import type { MediaItem, RecentProject, ReferenceItem, SetDesignCamera, SetDesignState, ShotPrompt } from '../types';
import SetProWorkspace from './set-pro/SetProWorkspace';
import { useFoldCopy } from '../setdesign/useFoldCopy.ts';

type SetDesignWorkspaceProps = {
  setDesign: SetDesignState | null;
  onChange: (next: SetDesignState) => void;
  mediaItems?: MediaItem[];
  references?: ReferenceItem[];
  shotPrompts?: ShotPrompt[];
  recentProjects?: RecentProject[];
  currentProjectName?: string | null;
  currentProjectPath?: string | null;
  apiKeyReady?: boolean;
  onAddGeneratedMedia?: (item: MediaItem) => void;
  onApplySnapshotToShot?: (payload: { shotNumber: number; imageUrl: string; mediaItem: MediaItem; camera: SetDesignCamera }) => void;
};

// The set itself is read and written through the command bus (useSetDesignAppBridge in App).
const SetDesignWorkspace: React.FC<SetDesignWorkspaceProps> = (props) => {
  useFoldCopy(props.currentProjectPath, props.setDesign, props.onChange);
  return (
    <SetProWorkspace
      mediaItems={props.mediaItems}
      references={props.references}
      shotPrompts={props.shotPrompts}
      recentProjects={props.recentProjects}
      currentProjectName={props.currentProjectName}
      currentProjectPath={props.currentProjectPath}
      onAddGeneratedMedia={props.onAddGeneratedMedia}
      apiKeyReady={props.apiKeyReady}
    />
  );
};

export default SetDesignWorkspace;
