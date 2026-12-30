// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the picker that takes a picture from the asset library of the recent projects. Moved as written, no behaviour change.
import React, { useState, useEffect } from 'react';
import { loadProjectFromFolder } from '../../services/projectService';
import { ReferenceItem, AngleMetadata, ShotPrompt, type RecentProject } from '../../types';
import { type LibraryTarget, type LibraryAsset } from './types';
import { isProtected, lockedMessage } from '../../services/referenceApproval';
import { notify } from '../../services/appDialogs';

export type UseLibraryPickerInputs = {
    setReferences: React.Dispatch<React.SetStateAction<ReferenceItem[]>>;
    applyReferenceVersion: (reference: ReferenceItem, nextUrl: string | null, nextAngles?: string[], modelLabel?: string | null, nextAngleMeta?: AngleMetadata[], extraVersions?: string[]) => Pick<ReferenceItem, 'imageUrl' | 'imageVersions' | 'selectedVersionIndex' | 'multiAngleUrls' | 'multiAngleMeta' | 'generatedBy' | 'imageVersionNotes'>;
    setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
    applyShotVersion: (shot: ShotPrompt, nextUrl: string, modelLabel?: string | null) => Pick<ShotPrompt, 'imageUrl' | 'imageVersions' | 'selectedVersionIndex' | 'generatedBy'>;
    recentProjects: RecentProject[];
    references: ReferenceItem[];
};

export function useLibraryPicker({ setReferences, applyReferenceVersion, setShotPrompts, applyShotVersion, recentProjects, references }: UseLibraryPickerInputs) {
    const [libraryPicker, setLibraryPicker] = useState<{ isOpen: boolean; target: LibraryTarget | null }>({ isOpen: false, target: null });
    const [libraryAssets, setLibraryAssets] = useState<LibraryAsset[]>([]);
    const [libraryStatus, setLibraryStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
    const [libraryError, setLibraryError] = useState<string | null>(null);
    const [librarySearch, setLibrarySearch] = useState('');

    const openLibraryPicker = (target: LibraryTarget) => {
        setLibrarySearch('');
        setLibraryError(null);
        setLibraryPicker({ isOpen: true, target });
    };

    const closeLibraryPicker = () => {
        setLibraryPicker({ isOpen: false, target: null });
    };

    const handleLibrarySelect = (asset: LibraryAsset) => {
        const target = libraryPicker.target;
        if (!target) return;
        if (target.kind === 'reference') {
            const locked = references.find(ref => ref.id === target.id);
            if (locked && isProtected(locked)) notify(lockedMessage(locked), { tone: 'warning' });
            setReferences(prev => prev.map(ref => ref.id === target.id
                ? isProtected(ref) ? ref : { ...ref, ...applyReferenceVersion(ref, asset.url, [], null) }
                : ref
            ));
        } else {
            setShotPrompts(prev => prev.map(shot => shot.shot === target.shot
                ? { ...shot, ...applyShotVersion(shot, asset.url, null) }
                : shot
            ));
        }
        closeLibraryPicker();
    };

    useEffect(() => {
        if (!libraryPicker.isOpen) return;
        let isActive = true;

        const loadLibraryAssets = async () => {
            if (recentProjects.length === 0) {
                setLibraryAssets([]);
                setLibraryStatus('ready');
                setLibraryError(null);
                return;
            }
            if (typeof window !== 'undefined' && !window.electron?.project) {
                setLibraryAssets([]);
                setLibraryStatus('error');
                setLibraryError('Asset library is available in the desktop app.');
                return;
            }

            setLibraryStatus('loading');
            setLibraryError(null);

            const candidates = recentProjects.filter(project => project.path);
            const results = await Promise.allSettled(
                candidates.map(async project => {
                    const loaded = await loadProjectFromFolder(project.path, { listing: true });
                    const projectName = loaded.name || project.name || 'Untitled Project';
                    const assets: LibraryAsset[] = [];

                    (loaded.mediaItems || [])
                        .filter(item => item.type === 'image' && item.url)
                        .forEach((item, index) => {
                            assets.push({
                                id: `media-${project.path}-${item.id || index}`,
                                name: item.name || 'image',
                                url: item.url,
                                projectName,
                                source: item.source,
                            });
                        });

                    (loaded.references || [])
                        .filter(ref => ref.imageUrl)
                        .forEach((ref, index) => {
                            assets.push({
                                id: `ref-${project.path}-${ref.id || index}`,
                                name: ref.name || 'reference',
                                url: ref.imageUrl!,
                                projectName,
                                detail: ref.type,
                            });
                        });

                    (loaded.projectHub?.shotPrompts || [])
                        .filter(shot => shot.imageUrl || shot.sketchUrl || shot.startFrameUrl)
                        .forEach((shot, index) => {
                            const url = shot.imageUrl || shot.sketchUrl || shot.startFrameUrl;
                            if (!url) return;
                            assets.push({
                                id: `shot-${project.path}-${shot.shot}-${index}`,
                                name: `Shot ${shot.shot}`,
                                url,
                                projectName,
                                detail: 'storyboard',
                            });
                        });

                    return assets;
                })
            );

            if (!isActive) return;

            const nextAssets: LibraryAsset[] = [];
            let failures = 0;
            results.forEach(result => {
                if (result.status === 'fulfilled') {
                    nextAssets.push(...result.value);
                } else {
                    failures += 1;
                }
            });

            if (failures > 0 && nextAssets.length === 0) {
                setLibraryError('Could not load assets from recent projects.');
                setLibraryStatus('error');
            } else {
                setLibraryStatus('ready');
            }
            setLibraryAssets(nextAssets);
        };

        loadLibraryAssets().catch(error => {
            if (!isActive) return;
            setLibraryAssets([]);
            setLibraryStatus('error');
            setLibraryError(error instanceof Error ? error.message : 'Failed to load assets.');
        });

        return () => {
            isActive = false;
        };
    }, [libraryPicker.isOpen, recentProjects]);

    const filteredLibraryAssets = libraryAssets.filter(asset => {
        const query = librarySearch.trim().toLowerCase();
        if (!query) return true;
        return (
            asset.name.toLowerCase().includes(query) ||
            asset.projectName.toLowerCase().includes(query) ||
            (asset.detail || '').toLowerCase().includes(query)
        );
    });

    return { libraryAssets, libraryPicker, libraryStatus, libraryError, librarySearch, setLibrarySearch, filteredLibraryAssets, openLibraryPicker, closeLibraryPicker, handleLibrarySelect };
}
