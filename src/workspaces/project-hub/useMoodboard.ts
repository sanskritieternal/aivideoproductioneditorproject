// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the moodboard of the Script step (upload, link to the concept references, PDF extract). Moved as written, no behaviour change.
import React, { useState } from 'react';
import { matchMoodboardImageToConcept } from '../../services/geminiService';
import { parsePdfScript, extractPdfPageImages } from '../../services/pdfParsingService';
import { ReferenceItem, StoryBible, ShotPrompt, AngleMetadata } from '../../types';
import { fileToBase64, getBase64FromUrl } from '../../utils/helpers';
import { confirmAction, notifyRemoved } from '../../services/appDialogs';
import { keepReplacedCopy } from '../../services/keepWork';
import { putAllBack, takeOut } from '../../utils/removed';
import { alignShotToConcept, buildContextReferencesFromConcept } from './conceptMatching';
import { type ProductionPhase } from './phases';
import { type MoodboardLinkReportEntry, type MoodboardImage, type MoodboardLinkRollback } from './types';

export type UseMoodboardInputs = {
    projectPath?: string | null;
    setStoryBible: React.Dispatch<React.SetStateAction<StoryBible>>;
    shotPrompts: ShotPrompt[];
    setShotPrompts: React.Dispatch<React.SetStateAction<ShotPrompt[]>>;
    setReferences: React.Dispatch<React.SetStateAction<ReferenceItem[]>>;
    moodboardItems: { id: string; url: string; label?: string; }[];
    setError: (value: string | null) => void;
    apiKeyReady: boolean;
    setIsLoading: React.Dispatch<React.SetStateAction<string | boolean>>;
    references: ReferenceItem[];
    storyBible: StoryBible;
    applyReferenceVersion: (reference: ReferenceItem, nextUrl: string | null, nextAngles?: string[], modelLabel?: string | null, nextAngleMeta?: AngleMetadata[], extraVersions?: string[]) => Pick<ReferenceItem, 'imageUrl' | 'imageVersions' | 'selectedVersionIndex' | 'multiAngleUrls' | 'multiAngleMeta' | 'generatedBy' | 'imageVersionNotes'>;
    setActivePhase: React.Dispatch<React.SetStateAction<ProductionPhase>>;
    handleError: (e: unknown) => void;
    updateBible: (updates: Partial<StoryBible>) => void;
    setScriptInputMode: React.Dispatch<React.SetStateAction<'paste' | 'generate'>>;
    fetchStyleSuggestions: (scriptText: string) => Promise<void>;
    canAnalyzeScript: boolean;
    runScriptBreakdown: (scriptText: string, options?: { syncSceneWall?: boolean; forceEnableSceneWall?: boolean; sceneWallSourceName?: string; chunkConcurrency?: number; }) => Promise<ReferenceItem[]>;
    canUseSceneWall: boolean;
    sceneWallEnabled: boolean;
};

export function useMoodboard({ projectPath, setStoryBible, shotPrompts, setShotPrompts, setReferences, moodboardItems, setError, apiKeyReady, setIsLoading, references, storyBible, applyReferenceVersion, setActivePhase, handleError, updateBible, setScriptInputMode, fetchStyleSuggestions, canAnalyzeScript, runScriptBreakdown, canUseSceneWall, sceneWallEnabled }: UseMoodboardInputs) {
    const [showMoodboard, setShowMoodboard] = useState(false);
    const [moodboardLinkSummary, setMoodboardLinkSummary] = useState<string | null>(null);
    const [moodboardLinkProgress, setMoodboardLinkProgress] = useState<{ phase: 'analyzing' | 'mapping'; processed: number; total: number } | null>(null);
    const [moodboardLinkReport, setMoodboardLinkReport] = useState<MoodboardLinkReportEntry[]>([]);

    const handleMoodboardUpload = async (files: FileList | null) => {
        if (!files || files.length === 0) return;
        const additions: MoodboardImage[] = await Promise.all(
            Array.from(files).map(async (file, index) => {
                const base64 = await fileToBase64(file);
                const mime = file.type || 'image/png';
                return {
                    id: `mood-${Date.now()}-${index}`,
                    url: `data:${mime};base64,${base64}`,
                };
            })
        );
        setStoryBible(prev => ({
            ...prev,
            moodboard: [...(prev.moodboard || []), ...additions],
        }));
    };

    const handleMoodboardRemove = (id: string) => {
        const removed = takeOut(moodboardItems, id);
        setStoryBible(prev => ({
            ...prev,
            moodboard: (prev.moodboard || []).filter(item => item.id !== id),
        }));
        setMoodboardLinkReport(prev => prev.filter(entry => entry.itemId !== id));
        if (removed.item) notifyRemoved('Moodboard picture removed.', () => setStoryBible(prev => ({ ...prev, moodboard: removed.putBack(prev.moodboard || []) })));
    };

    const handleMoodboardClear = () => {
        const before = moodboardItems;
        setStoryBible(prev => ({ ...prev, moodboard: [] }));
        setMoodboardLinkSummary(null);
        setMoodboardLinkProgress(null);
        setMoodboardLinkReport([]);
        if (before.length > 0) notifyRemoved(`Moodboard cleared: ${before.length} picture${before.length === 1 ? '' : 's'} removed.`, () => setStoryBible(prev => ({ ...prev, moodboard: putAllBack(before, prev.moodboard || []) })));
    };

    const buildMoodboardLinkSummary = (entries: MoodboardLinkReportEntry[]) => {
        const linked = entries.filter(entry => entry.action === 'linked').length;
        const created = entries.filter(entry => entry.action === 'created').length;
        const skipped = entries.filter(entry => entry.action === 'skipped').length;
        const pending = entries.filter(entry =>
            (entry.action === 'linked' || entry.action === 'created') && entry.decision === 'pending'
        ).length;
        return `Auto-link finished: ${linked} linked, ${created} created, ${skipped} skipped. Pending review: ${pending}.`;
    };

    const updateMoodboardReport = (updater: (prev: MoodboardLinkReportEntry[]) => MoodboardLinkReportEntry[]) => {
        setMoodboardLinkReport(prev => {
            const next = updater(prev);
            setMoodboardLinkSummary(next.length > 0 ? buildMoodboardLinkSummary(next) : null);
            return next;
        });
    };

    const syncShotsWithConceptReferences = (nextReferences: ReferenceItem[]) => {
        if (shotPrompts.length === 0) return;
        setShotPrompts(prev => prev.map((shot) => {
            const aligned = alignShotToConcept(shot, nextReferences);
            return {
                ...shot,
                characters: aligned.characters,
                products: aligned.products,
                environment: aligned.environment,
                contextReferences: buildContextReferencesFromConcept({ ...aligned, contextReferences: [] }, nextReferences),
            };
        }));
    };

    const optimizeMoodboardImageForVision = async (url: string): Promise<{ base64: string; mimeType: string }> => {
        const image = await getBase64FromUrl(url);
        if (typeof document === 'undefined') return image;

        const src = `data:${image.mimeType};base64,${image.base64}`;
        const loaded = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Failed to decode moodboard image.'));
            img.src = src;
        });

        const maxSide = 1152;
        const largestSide = Math.max(loaded.width, loaded.height);
        if (!largestSide || largestSide <= maxSide) return image;

        const scale = maxSide / largestSide;
        const targetWidth = Math.max(1, Math.round(loaded.width * scale));
        const targetHeight = Math.max(1, Math.round(loaded.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const context = canvas.getContext('2d');
        if (!context) return image;
        context.drawImage(loaded, 0, 0, targetWidth, targetHeight);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
        const parts = dataUrl.split(',');
        if (parts.length !== 2) return image;
        return { mimeType: 'image/jpeg', base64: parts[1] };
    };

    const handleApproveMoodboardLink = (itemId: string) => {
        updateMoodboardReport(prev => prev.map(entry =>
            entry.itemId === itemId && entry.decision === 'pending'
                ? { ...entry, decision: 'approved' }
                : entry
        ));
    };

    const handleRejectMoodboardLink = (itemId: string) => {
        let rollback: MoodboardLinkRollback | null = null;
        updateMoodboardReport(prev => prev.map(entry => {
            if (entry.itemId !== itemId || entry.decision !== 'pending') return entry;
            rollback = entry.rollback;
            return { ...entry, decision: 'rejected' };
        }));

        const rollbackValue = rollback;
        if (!rollbackValue || rollbackValue.kind === 'none') return;

        setReferences(prev => {
            let next = prev;
            if (rollbackValue.kind === 'created') {
                next = prev.filter(ref => ref.id !== rollbackValue.referenceId);
            } else {
                next = prev.map(ref => ref.id === rollbackValue.referenceBefore.id ? rollbackValue.referenceBefore : ref);
            }
            syncShotsWithConceptReferences(next);
            return next;
        });
    };

    const autoLinkMoodboardToConcept = async (items?: Array<{ id: string; url: string; label?: string }>) => {
        const sourceItems = (items && items.length > 0 ? items : moodboardItems).filter(item => !!item.url);
        if (sourceItems.length === 0) {
            setError('Upload moodboard images first.');
            return;
        }
        if (!apiKeyReady) {
            setError('Add your API key first to run auto-link.');
            return;
        }

        setIsLoading('Auto-linking moodboard to concept references...');
        setError(null);
        setMoodboardLinkSummary(null);
        setMoodboardLinkProgress(null);
        setMoodboardLinkReport([]);

        try {
            const normalized = (value?: string) => (value || '').trim().toLowerCase();
            const mergeTags = (left?: string[], right?: string[]) =>
                Array.from(new Set([...(left || []), ...(right || [])].map(tag => tag.trim()).filter(Boolean)));
            const analyzeConcurrency = 3;
            const baseReferences = [...references];
            type AnalyzedMoodboardItem = {
                item: { id: string; url: string; label?: string };
                label: string;
                match?: Awaited<ReturnType<typeof matchMoodboardImageToConcept>>;
                errorReason?: string;
            };

            let nextReferences = [...references];
            let linkedCount = 0;
            let createdCount = 0;
            let skippedCount = 0;
            const reportEntries: MoodboardLinkReportEntry[] = [];

            const cappedItems = sourceItems.slice(0, 12);
            const analyzedItems: AnalyzedMoodboardItem[] = [];
            let analyzedCount = 0;
            for (let start = 0; start < cappedItems.length; start += analyzeConcurrency) {
                const chunk = cappedItems.slice(start, start + analyzeConcurrency);
                const chunkResults = await Promise.all(chunk.map(async (item, offset) => {
                    const index = start + offset;
                    const label = item.label || `Moodboard ${index + 1}`;
                    try {
                        const image = await optimizeMoodboardImageForVision(item.url);
                        const match = await matchMoodboardImageToConcept({
                            image,
                            references: baseReferences,
                            script: storyBible.script,
                        });
                        return { item, label, match } as AnalyzedMoodboardItem;
                    } catch (error) {
                        console.error('Moodboard auto-link analysis failed for item', item.id, error);
                        return { item, label, errorReason: 'analysis failed for this image' } as AnalyzedMoodboardItem;
                    }
                }));
                analyzedItems.push(...chunkResults);
                analyzedCount += chunk.length;
                setMoodboardLinkProgress({ phase: 'analyzing', processed: analyzedCount, total: cappedItems.length });
                setIsLoading(`Auto-link: analyzing ${analyzedCount}/${cappedItems.length} images...`);
            }

            for (let index = 0; index < analyzedItems.length; index += 1) {
                const analyzed = analyzedItems[index];
                const { item, label } = analyzed;
                setMoodboardLinkProgress({ phase: 'mapping', processed: index + 1, total: analyzedItems.length });
                setIsLoading(`Auto-link: mapping ${index + 1}/${analyzedItems.length} images...`);

                if (!analyzed.match) {
                    skippedCount += 1;
                    reportEntries.push({
                        itemId: item.id,
                        label,
                        type: 'environment',
                        confidence: 0,
                        action: 'skipped',
                        reason: analyzed.errorReason || 'analysis failed for this image',
                        decision: 'approved',
                        rollback: { kind: 'none' },
                    });
                    continue;
                }

                const match = analyzed.match;
                const confidence = Math.max(0, Math.min(1, match.confidence || 0));
                const minLinkConfidence = match.type === 'character' ? 0.74 : 0.66;
                const minCreateConfidence = match.type === 'character' ? 0.7 : 0.55;

                let targetIndex = -1;
                let targetReason = '';
                if (match.referenceId) {
                    const byIdIndex = nextReferences.findIndex(ref => ref.id === match.referenceId);
                    if (byIdIndex >= 0 && nextReferences[byIdIndex].type === match.type && confidence >= Math.max(0.55, minLinkConfidence - 0.18)) {
                        targetIndex = byIdIndex;
                        targetReason = 'matched by reference id';
                    }
                }
                if (targetIndex === -1 && confidence >= minLinkConfidence) {
                    targetIndex = nextReferences.findIndex(
                        ref => ref.type === match.type && normalized(ref.name) === normalized(match.name)
                    );
                    if (targetIndex >= 0) targetReason = 'matched by exact type+name';
                }
                if (targetIndex === -1 && confidence >= minLinkConfidence + 0.12) {
                    targetIndex = nextReferences.findIndex((ref) => {
                        if (ref.type !== match.type) return false;
                        const a = normalized(ref.name);
                        const b = normalized(match.name);
                        return a.includes(b) || b.includes(a);
                    });
                    if (targetIndex >= 0) targetReason = 'matched by fuzzy type+name';
                }

                if (targetIndex >= 0) {
                    const target = nextReferences[targetIndex];
                    const referenceBefore: ReferenceItem = JSON.parse(JSON.stringify(target));
                    nextReferences[targetIndex] = {
                        ...target,
                        ...applyReferenceVersion(target, item.url, undefined, 'Moodboard import'),
                        description: target.description || match.description || '',
                        tags: mergeTags(target.tags, match.tags),
                    };
                    linkedCount += 1;
                    reportEntries.push({
                        itemId: item.id,
                        label,
                        type: match.type,
                        confidence,
                        action: 'linked',
                        targetName: target.name,
                        reason: targetReason || 'linked to existing reference',
                        decision: 'pending',
                        rollback: { kind: 'linked', referenceBefore },
                    });
                } else if (confidence >= minCreateConfidence) {
                    const id = `${match.type}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
                    const newName = (match.name || item.label || `${match.type} reference`).trim();
                    nextReferences.push({
                        id,
                        type: match.type,
                        name: newName,
                        description: (match.description || '').trim(),
                        prompt: '',
                        imageUrl: item.url,
                        imageVersions: [item.url],
                        selectedVersionIndex: 0,
                        imageVersionNotes: ['Imported from moodboard'],
                        isGenerating: false,
                        tags: mergeTags([], match.tags),
                        generatedBy: 'Moodboard import',
                    });
                    createdCount += 1;
                    reportEntries.push({
                        itemId: item.id,
                        label,
                        type: match.type,
                        confidence,
                        action: 'created',
                        targetName: newName,
                        reason: 'no reliable existing match',
                        decision: 'pending',
                        rollback: { kind: 'created', referenceId: id },
                    });
                } else {
                    skippedCount += 1;
                    reportEntries.push({
                        itemId: item.id,
                        label,
                        type: match.type,
                        confidence,
                        action: 'skipped',
                        reason: `low confidence (${Math.round(confidence * 100)}%)`,
                        decision: 'approved',
                        rollback: { kind: 'none' },
                    });
                }
            }

            setReferences(nextReferences);
            setMoodboardLinkReport(reportEntries);
            setMoodboardLinkSummary(reportEntries.length > 0 ? buildMoodboardLinkSummary(reportEntries) : null);
            syncShotsWithConceptReferences(nextReferences);
            setActivePhase('concept');
            if (linkedCount === 0 && createdCount === 0 && skippedCount > 0) {
                setError('No reliable mappings found. Check Auto-Link report and adjust references manually.');
            } else {
                setError(null);
            }
        } catch (error) {
            handleError(error);
        } finally {
            setMoodboardLinkProgress(null);
            setIsLoading(false);
        }
    };

    const handlePdfMoodboardExtract = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const isLargePdf = file.size > 25 * 1024 * 1024;
        const maxPages = isLargePdf ? 8 : 12;
        setIsLoading('Extracting PDF text and images...');
        try {
            const [scriptContent, pageImages] = await Promise.all([
                parsePdfScript(file, { maxPages: isLargePdf ? 12 : undefined }),
                extractPdfPageImages(file, {
                    scale: 0.95,
                    imageOnly: true,
                    maxPages,
                    concurrency: isLargePdf ? 4 : 3,
                    maxDimension: 1280,
                    outputFormat: 'image/jpeg',
                    quality: 0.68,
                    forcePortrait: true,
                    onProgress: (processed, total) => {
                        setIsLoading(`Extracting PDF images ${processed}/${total}...`);
                    },
                }),
            ]);

            let cleanedScript = scriptContent?.trim() || '';
            const oldScript = (storyBible.script || '').trim();
            if (cleanedScript && oldScript && oldScript !== cleanedScript) {
                // The pictures are taken either way; the script is only replaced when the person says so (F-0056).
                const replace = await confirmAction('This project already has a script. Replace it with the text of this PDF? The old script is kept as a version.', { confirmLabel: 'Replace script', cancelLabel: 'Keep my script', danger: true });
                if (replace) {
                    await keepReplacedCopy(projectPath, 'script', { script: storyBible.script });
                    updateBible({ scriptRevisions: [...(storyBible.scriptRevisions ?? []), { id: `rev-${Date.now()}-pdf`, label: 'Before PDF to Moodboard', createdAt: new Date().toISOString(), script: storyBible.script }] });
                } else {
                    cleanedScript = '';
                }
            }
            if (cleanedScript) {
                updateBible({
                    script: cleanedScript,
                    title: storyBible.title || file.name.replace(/\.[^/.]+$/, ""),
                });
                setScriptInputMode('paste');
                fetchStyleSuggestions(cleanedScript);
                if (canAnalyzeScript && !isLargePdf) {
                    setIsLoading('Analyzing PDF content...');
                    await runScriptBreakdown(cleanedScript, {
                        syncSceneWall: canUseSceneWall && sceneWallEnabled,
                        sceneWallSourceName: file.name,
                    });
                }
            }

            if (pageImages.length > 0) {
                const stamp = Date.now();
                const additions = pageImages.map((item, index) => ({
                    id: `pdf-mood-${stamp}-${index}`,
                    url: item.dataUrl,
                    label: `PDF Page ${item.page}`,
                }));
                setStoryBible(prev => ({
                    ...prev,
                    moodboard: [...(prev.moodboard || []), ...additions],
                }));
                setShowMoodboard(true);
                await autoLinkMoodboardToConcept(additions.slice(0, maxPages));
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to extract PDF content.');
        } finally {
            setIsLoading(false);
            if (e.currentTarget) e.currentTarget.value = '';
        }
    };

    return { showMoodboard, setShowMoodboard, moodboardLinkSummary, moodboardLinkProgress, moodboardLinkReport, handleMoodboardUpload, handleMoodboardRemove, handleMoodboardClear, handleApproveMoodboardLink, handleRejectMoodboardLink, autoLinkMoodboardToConcept, handlePdfMoodboardExtract };
}
