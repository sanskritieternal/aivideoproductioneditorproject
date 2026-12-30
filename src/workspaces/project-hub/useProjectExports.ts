// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the storyboard PDF and the Premiere / Resolve XML exports. Moved as written, no behaviour change.
import { screenOrder } from '../../utils/shotOrder';
import React from 'react';
import { planStoryboardPdfDetailPages } from '../../services/storyboardPdfLayout';
import { ShotPrompt, StoryBible, type SceneWallSceneCard } from '../../types';
import { buildFcpxmlFromShotPrompts, downloadTextFile } from '../../utils/fcpxmlExport';
import { getVideoDuration } from '../../utils/helpers';
import { CAMERA_PRESETS, type LensPreset } from './cameraPresets';
import { type DirectorPersona } from './directorPersonas';

export type UseProjectExportsInputs = {
    storyboardVisibleShots: ShotPrompt[];
    storyBible: StoryBible;
    storyboardSceneFilteringAvailable: boolean;
    storyboardSceneView: 'selected' | 'all';
    selectedSceneWallScene: SceneWallSceneCard;
    visualStyle: string;
    cameraPresetId: string;
    LENS_PRESETS: LensPreset[];
    lensPresetId: string;
    directorPersonas: DirectorPersona[];
    getShotPersonaId: (shot: ShotPrompt) => string;
    directorPersonaMeta: DirectorPersona;
    formatShotLabel: (shot: { shot: number; sceneNumber?: number; sceneShotNumber?: number; shotLabel?: string; }) => string;
    shotPrompts: ShotPrompt[];
    setError: (value: string | null) => void;
    setIsLoading: React.Dispatch<React.SetStateAction<string | boolean>>;
    projectPath: string;
    pushUiStatus: (message: string) => void;
    handleError: (e: unknown) => void;
};

export function useProjectExports({ storyboardVisibleShots, storyBible, storyboardSceneFilteringAvailable, storyboardSceneView, selectedSceneWallScene, visualStyle, cameraPresetId, LENS_PRESETS, lensPresetId, directorPersonas, getShotPersonaId, directorPersonaMeta, formatShotLabel, shotPrompts, setError, setIsLoading, projectPath, pushUiStatus, handleError }: UseProjectExportsInputs) {
    const escapeHtml = (value: string) => {
        return value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    const sanitizeFileSegment = (value: string) => {
        const cleaned = value
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 64);
        return cleaned || 'storyboard';
    };

    const toDataUrl = async (blob: Blob) => {
        return new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                if (typeof reader.result === 'string') {
                    resolve(reader.result);
                    return;
                }
                reject(new Error('Failed to read blob.'));
            };
            reader.onerror = () => reject(reader.error || new Error('Failed to read blob.'));
            reader.readAsDataURL(blob);
        });
    };

    const resolveStoryboardExportImage = async (url?: string) => {
        if (!url) return '';
        if (url.startsWith('data:')) return url;
        if (!url.startsWith('blob:')) return url;

        try {
            const response = await fetch(url);
            if (!response.ok) return url;
            const blob = await response.blob();
            return await toDataUrl(blob);
        } catch {
            return url;
        }
    };

    const buildStoryboardExportHtml = async () => {
        const exportShots = screenOrder(storyboardVisibleShots);
        if (exportShots.length === 0) {
            throw new Error('No storyboard shots available to export.');
        }

        const exportedAt = new Date();
        const projectTitle = storyBible.title?.trim() || 'Untitled Project';
        const scopeLabel = storyboardSceneFilteringAvailable && storyboardSceneView === 'selected'
            ? `Selected Scene${selectedSceneWallScene?.sceneNumber ? ` ${selectedSceneWallScene.sceneNumber}` : ''}`
            : 'All Visible Shots';
        const logline = storyBible.logline?.trim();
        const styleLabel = visualStyle?.trim() || 'Not set';

        const shotCardGroups = await Promise.all(exportShots.map(async (shot) => {
            const cameraPreset = CAMERA_PRESETS.find((preset) => preset.id === (shot.cameraPresetId || cameraPresetId));
            const lensPreset = LENS_PRESETS.find((preset) => preset.id === (shot.lensPresetId || lensPresetId));
            const personaLabel = (directorPersonas.find((persona) => persona.id === getShotPersonaId(shot)) || directorPersonaMeta)?.label || 'Default';
            const imageSrc = await resolveStoryboardExportImage(shot.imageUrl || shot.sketchUrl);
            const tags = [
                ...shot.characters.map((name) => ({ label: name, type: 'character' })),
                ...(shot.environment ? [{ label: shot.environment, type: 'environment' as const }] : []),
                ...((shot.products || []).map((name) => ({ label: name, type: 'product' }))),
            ];
            const tagMarkup = tags.length > 0
                ? `<div class="tag-row">${tags.map((tag) => `<span class="tag tag-${tag.type}">${escapeHtml(tag.label)}</span>`).join('')}</div>`
                : '';
            const voiceText = shot.voiceoverText?.trim();
            const motionPrompt = shot.motionPrompt?.trim();
            const contextLines = (shot.contextReferences || [])
                .filter((ref) => (ref.name || '').trim() || (ref.purpose || '').trim())
                .slice(0, 4)
                .map((ref) => `${(ref.name || ref.tag || 'Reference').trim()}${ref.purpose?.trim() ? `: ${ref.purpose.trim()}` : ''}`);

            const description = (shot.description || '').trim();
            const prompt = (shot.prompt || '').trim();
            const duplicateDescription = Boolean(description && prompt && description === prompt);
            const detailEntries = [
                { label: duplicateDescription ? 'Description and Prompt' : 'Prompt', copy: prompt || 'No prompt', mono: true },
                ...(motionPrompt ? [{ label: 'Motion Prompt', copy: motionPrompt }] : []),
                ...(voiceText ? [{ label: 'Voiceover', copy: voiceText }] : []),
                ...(contextLines.length > 0 ? [{ label: 'Context References', copy: contextLines.join('\n') }] : []),
            ];
            const detailPages = planStoryboardPdfDetailPages(detailEntries);
            const renderDetails = (page: typeof detailPages[number]) => page.map((entry) => `
                <div class="detail-block">
                    <div class="detail-label">${escapeHtml(entry.label)}${entry.continued ? ' (continued)' : ''}</div>
                    <div class="detail-copy${entry.mono ? ' mono' : ''}">${escapeHtml(entry.copy)}</div>
                </div>
            `).join('');
            const shotHeader = `
                <div class="shot-topline">
                    <div>
                        <div class="shot-label">Shot ${escapeHtml(formatShotLabel(shot))}</div>
                        <div class="shot-meta-line">Director: ${escapeHtml(personaLabel)}</div>
                    </div>
                    <div class="shot-meta">
                        <span>Camera: ${escapeHtml(cameraPreset?.label || 'Auto')}</span>
                        <span>Lens: ${escapeHtml(lensPreset?.label || 'Auto')}</span>
                    </div>
                </div>`;

            const pageFooter = (label: string) => `<footer class="page-footer"><span>${escapeHtml(projectTitle)} Storyboard</span><span>${escapeHtml(label)} · Page {{PAGE_NUMBER}}</span></footer>`;
            const firstPage = `
                <article class="shot-card shot-page" data-shot="${escapeHtml(formatShotLabel(shot))}" data-page-kind="shot">
                    <div class="shot-media ${imageSrc ? '' : 'shot-media-empty'}">
                        ${imageSrc
                            ? `<img src="${escapeHtml(imageSrc)}" alt="Shot ${escapeHtml(formatShotLabel(shot))}" />`
                            : `<div class="shot-placeholder">No storyboard frame</div>`}
                    </div>
                    <div class="shot-body">
                        ${shotHeader}
                        ${!duplicateDescription ? `<p class="shot-description">${escapeHtml(description || prompt || 'No description')}</p>` : ''}
                        ${tagMarkup}
                        ${renderDetails(detailPages[0] || [])}
                    </div>
                    ${pageFooter(`Shot ${formatShotLabel(shot)}`)}
                </article>
            `;
            const continuationPages = detailPages.slice(1).map((page, index) => `
                <article class="shot-card shot-page shot-continuation" data-shot="${escapeHtml(formatShotLabel(shot))}" data-page-kind="continuation">
                    <div class="shot-body">
                        <div class="continuation-label">Shot ${escapeHtml(formatShotLabel(shot))} · continuation ${index + 1}</div>
                        ${renderDetails(page)}
                    </div>
                    ${pageFooter(`Shot ${formatShotLabel(shot)} continuation ${index + 1}`)}
                </article>
            `);
            return [firstPage, ...continuationPages];
        }));
        const shotPages = shotCardGroups.flat().map((page, index) => page.replace('{{PAGE_NUMBER}}', String(index + 2)));

        return `
            <!doctype html>
            <html lang="en">
                <head>
                    <meta charset="utf-8" />
                    <title>${escapeHtml(projectTitle)} Storyboard</title>
                    <style>
                        @page {
                            size: A4 landscape;
                            margin: 12mm;
                        }
                        * {
                            box-sizing: border-box;
                        }
                        html, body {
                            margin: 0;
                            padding: 0;
                            font-family: Arial, Helvetica, sans-serif;
                            color: #0f172a;
                            background: #f8fafc;
                        }
                        body {
                            padding: 0;
                        }
                        .report {
                            display: flex;
                            flex-direction: column;
                            gap: 12px;
                        }
                        .summary {
                            background: linear-gradient(135deg, #0f172a, #1e293b 60%, #334155);
                            color: #f8fafc;
                            border-radius: 18px;
                            padding: 18px 22px;
                            break-inside: avoid;
                            position: relative;
                        }
                        .eyebrow {
                            font-size: 11px;
                            letter-spacing: 0.18em;
                            text-transform: uppercase;
                            opacity: 0.72;
                            margin-bottom: 10px;
                        }
                        h1 {
                            margin: 0;
                            font-size: 28px;
                            line-height: 1.1;
                        }
                        .logline {
                            margin: 10px 0 0;
                            font-size: 13px;
                            line-height: 1.5;
                            color: rgba(248, 250, 252, 0.88);
                            max-width: 900px;
                        }
                        .summary-grid {
                            display: grid;
                            grid-template-columns: repeat(4, minmax(0, 1fr));
                            gap: 10px;
                            margin-top: 16px;
                        }
                        .summary-card {
                            background: rgba(255, 255, 255, 0.08);
                            border: 1px solid rgba(255, 255, 255, 0.14);
                            border-radius: 12px;
                            padding: 10px 12px;
                        }
                        .summary-label {
                            font-size: 10px;
                            text-transform: uppercase;
                            letter-spacing: 0.14em;
                            opacity: 0.68;
                            margin-bottom: 6px;
                        }
                        .summary-value {
                            font-size: 13px;
                            font-weight: 700;
                        }
                        .shot-card {
                            background: #ffffff;
                            border: 1px solid #dbe4f0;
                            border-radius: 18px;
                            overflow: hidden;
                            display: grid;
                            grid-template-columns: 40% 60%;
                            min-height: 250px;
                            break-inside: avoid;
                            page-break-inside: avoid;
                            box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
                        }
                        .continuation-label {
                            font-size: 18px;
                            font-weight: 800;
                            padding-bottom: 10px;
                            border-bottom: 2px solid #cbd5e1;
                        }
                        .page-footer {
                            position: absolute;
                            left: 0;
                            right: 0;
                            bottom: 0;
                            display: flex;
                            justify-content: space-between;
                            gap: 12px;
                            border-top: 1px solid #cbd5e1;
                            padding-top: 5px;
                            color: #64748b;
                            font-size: 8px;
                            letter-spacing: 0.04em;
                        }
                        .summary .page-footer {
                            left: 22px;
                            right: 22px;
                            bottom: 14px;
                            border-color: rgba(255, 255, 255, 0.22);
                            color: rgba(248, 250, 252, 0.72);
                        }
                        .shot-media {
                            background: #0f172a;
                            min-height: 250px;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            overflow: hidden;
                        }
                        .shot-media img {
                            width: 100%;
                            height: 100%;
                            object-fit: cover;
                            display: block;
                        }
                        .shot-media-empty {
                            background: linear-gradient(135deg, #1f2937, #111827);
                        }
                        .shot-placeholder {
                            color: rgba(255, 255, 255, 0.7);
                            font-size: 14px;
                            letter-spacing: 0.08em;
                            text-transform: uppercase;
                        }
                        .shot-body {
                            padding: 16px 18px;
                            display: flex;
                            flex-direction: column;
                            gap: 10px;
                        }
                        .shot-topline {
                            display: flex;
                            align-items: flex-start;
                            justify-content: space-between;
                            gap: 12px;
                        }
                        .shot-label {
                            font-size: 22px;
                            font-weight: 800;
                            line-height: 1.1;
                            margin-bottom: 4px;
                        }
                        .shot-meta-line {
                            font-size: 11px;
                            color: #475569;
                            text-transform: uppercase;
                            letter-spacing: 0.12em;
                        }
                        .shot-meta {
                            display: flex;
                            flex-direction: column;
                            gap: 4px;
                            align-items: flex-end;
                            font-size: 11px;
                            color: #334155;
                            text-align: right;
                        }
                        .shot-description {
                            margin: 0;
                            font-size: 13px;
                            line-height: 1.5;
                            color: #1e293b;
                        }
                        .tag-row {
                            display: flex;
                            flex-wrap: wrap;
                            gap: 6px;
                        }
                        .tag {
                            display: inline-flex;
                            align-items: center;
                            border-radius: 999px;
                            padding: 4px 8px;
                            font-size: 10px;
                            font-weight: 700;
                            letter-spacing: 0.04em;
                        }
                        .tag-character {
                            background: #ede9fe;
                            color: #6d28d9;
                        }
                        .tag-environment {
                            background: #ccfbf1;
                            color: #0f766e;
                        }
                        .tag-product {
                            background: #fce7f3;
                            color: #be185d;
                        }
                        .detail-block {
                            border-top: 1px solid #e2e8f0;
                            padding-top: 8px;
                        }
                        .detail-label {
                            font-size: 10px;
                            font-weight: 800;
                            letter-spacing: 0.14em;
                            text-transform: uppercase;
                            color: #64748b;
                            margin-bottom: 5px;
                        }
                        .detail-copy {
                            font-size: 11px;
                            line-height: 1.45;
                            color: #334155;
                            white-space: pre-wrap;
                            word-break: break-word;
                        }
                        .mono {
                            font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
                            font-size: 10.5px;
                        }
                        .context-list {
                            margin: 0;
                            padding-left: 18px;
                            font-size: 11px;
                            line-height: 1.45;
                            color: #334155;
                        }
                        @media print {
                            html, body { background: #fff; }
                            .report { display: block; }
                            .summary { break-after: page; min-height: 186mm; }
                            .shot-card { display: block; min-height: 186mm; position: relative; padding-bottom: 8mm; overflow: visible; border: 0; border-radius: 0; box-shadow: none; break-before: auto; break-after: page; break-inside: avoid; page-break-inside: avoid; }
                            .shot-media { float: left; width: 34%; height: 150px; min-height: 0; margin: 0 16px 10px 0; }
                            .shot-media img { object-fit: contain; }
                            .shot-body { display: block; padding: 0; }
                            .shot-topline { margin-bottom: 8px; }
                            .shot-description, .detail-copy, .mono { font-size: 8.5px; line-height: 1.24; }
                            .detail-block { margin-top: 6px; padding-top: 6px; }
                            .detail-label { break-after: avoid; }
                            .shot-card::after { content: ''; display: block; clear: both; }
                            .shot-continuation .shot-body { padding: 0; }
                        }
                    </style>
                </head>
                <body>
                    <main class="report">
                        <section class="summary">
                            <div class="eyebrow">AI Video Production Editor</div>
                            <h1>${escapeHtml(projectTitle)} Storyboard</h1>
                            ${logline ? `<p class="logline">${escapeHtml(logline)}</p>` : ''}
                            <div class="summary-grid">
                                <div class="summary-card">
                                    <div class="summary-label">Shots</div>
                                    <div class="summary-value">${exportShots.length}</div>
                                </div>
                                <div class="summary-card">
                                    <div class="summary-label">Scope</div>
                                    <div class="summary-value">${escapeHtml(scopeLabel)}</div>
                                </div>
                                <div class="summary-card">
                                    <div class="summary-label">Style</div>
                                    <div class="summary-value">${escapeHtml(styleLabel)}</div>
                                </div>
                                <div class="summary-card">
                                    <div class="summary-label">Exported</div>
                                    <div class="summary-value">${escapeHtml(exportedAt.toLocaleString())}</div>
                                </div>
                            </div>
                            <footer class="page-footer"><span>${escapeHtml(projectTitle)} Storyboard</span><span>Overview · Page 1</span></footer>
                        </section>
                        ${shotPages.join('')}
                    </main>
                </body>
            </html>
        `;
    };

    const openStoryboardPdfPrintWindow = (html: string) => {
        const blob = new Blob([html], { type: 'text/html' });
        const iframeUrl = URL.createObjectURL(blob);
        const iframe = document.createElement('iframe');
        // Defense in depth: this HTML is escaped above, but an unsandboxed iframe would still
        // run any script that got through with this Electron window's full privileges.
        iframe.sandbox.add('allow-same-origin');
        iframe.style.position = 'fixed';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.opacity = '0';
        iframe.style.pointerEvents = 'none';
        iframe.style.border = '0';

        const cleanup = () => {
            window.setTimeout(() => {
                URL.revokeObjectURL(iframeUrl);
                iframe.remove();
            }, 1000);
        };

        iframe.onload = () => {
            const frameWindow = iframe.contentWindow;
            if (!frameWindow) {
                cleanup();
                return;
            }

            const handleAfterPrint = () => {
                frameWindow.removeEventListener('afterprint', handleAfterPrint);
                cleanup();
            };

            frameWindow.addEventListener('afterprint', handleAfterPrint);
            window.setTimeout(() => {
                try {
                    frameWindow.focus();
                    frameWindow.print();
                } catch {
                    cleanup();
                }
            }, 300);
        };

        iframe.src = iframeUrl;
        document.body.appendChild(iframe);
    };

    const buildFcpxml = async () => {
        return buildFcpxmlFromShotPrompts({
            projectName: storyBible.title || 'Rough Cut',
            fps: 30,
            width: 1920,
            height: 1080,
            shots: shotPrompts,
            getDuration: getVideoDuration,
        });
    };

    const handleExportXml = async (target: 'premiere' | 'resolve') => {
        try {
            const xml = await buildFcpxml();
            const projectSegment = sanitizeFileSegment(storyBible.title || 'ai_video_studio');
            downloadTextFile(`${projectSegment}_${target}.fcpxml`, xml, 'application/xml');
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            setError(msg);
        }
    };

    const handleExportStoryboardPdf = async () => {
        try {
            setIsLoading('Exporting Storyboard PDF...');
            const html = await buildStoryboardExportHtml();
            const defaultFileName = `${sanitizeFileSegment(storyBible.title || 'storyboard')}-storyboard.pdf`;
            const exportApi = window.electron?.project?.exportStoryboardPdf;

            if (exportApi) {
                const result = await exportApi({
                    folderPath: projectPath,
                    defaultFileName,
                    html,
                });
                if (result.canceled) return;
                if (!result.ok) {
                    throw new Error(result.error || 'Storyboard PDF export failed.');
                }
                pushUiStatus(result.outputPath ? `Storyboard PDF exported to ${result.outputPath}` : 'Storyboard PDF exported.');
                return;
            }

            openStoryboardPdfPrintWindow(html);
            pushUiStatus('Print dialog opened. Choose "Save as PDF" to export.');
        } catch (e) {
            handleError(e);
        } finally {
            setIsLoading(false);
        }
    };

    return { handleExportXml, handleExportStoryboardPdf };
}
