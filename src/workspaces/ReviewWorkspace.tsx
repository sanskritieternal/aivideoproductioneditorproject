import React, { useEffect, useMemo, useState } from 'react';
import { NumberBox } from '../components/DraftBoxes';
import {
  ChangeRequest,
  DirectorFeedback,
  MediaItem,
  NamingTemplate,
  ProjectCollaborativeLock,
  ReviewData,
  ReferenceItem,
  ShotAnnotation,
  ShotTask,
  ShotPrompt,
  StoryBible,
  UserProfile,
} from '../types';
import { ActionBar } from '../components/calm/CalmParts';
import { renderNamingTemplate } from '../utils/naming';
import {
  addChangeRequest,
  REQUEST_LEVELS,
  requestDetailRows,
  type RequestDetails,
  getAffectedShotNumbers as matchAffectedShots,
  getProjectNamingTemplate,
  missingShotAssets,
  removeChangeRequest,
  saveShotAnnotation,
  setProjectNamingTemplate,
  upsertFeedback as upsertFeedbackEntry,
} from '../services/reviewLogic';
import AnnotationModal from '../components/AnnotationModal';

interface ReviewWorkspaceProps {
  reviewData: ReviewData;
  setReviewData: React.Dispatch<React.SetStateAction<ReviewData>>;
  projectName?: string | null;
  storyBible: StoryBible;
  references: ReferenceItem[];
  shotPrompts: ShotPrompt[];
  mediaItems: MediaItem[];
  profiles: UserProfile[];
  activeProfileId?: string | null;
  namingTemplates: NamingTemplate[];
  setNamingTemplates: React.Dispatch<React.SetStateAction<NamingTemplate[]>>;
  collaborativeLocks?: ProjectCollaborativeLock[];
}

type ReviewAssetCard = {
  id: string;
  label: string;
  type: 'image' | 'video';
  url: string;
  kind: 'image' | 'video' | 'sketch';
  annotation?: {
    shotNumber: number;
    assetType: ShotAnnotation['assetType'];
    assetLabel: string;
  };
  hasAnnotation?: boolean;
};

const resolveProfileName = (profiles: UserProfile[], id?: string) => {
  if (!id) return 'Unknown';
  return profiles.find((profile) => profile.id === id)?.name || 'Unknown';
};

const ReviewWorkspace: React.FC<ReviewWorkspaceProps> = ({
  reviewData,
  setReviewData,
  projectName,
  storyBible,
  references,
  shotPrompts,
  mediaItems,
  profiles,
  activeProfileId,
  namingTemplates,
  setNamingTemplates,
  collaborativeLocks = [],
}) => {
  const feedback = reviewData.directorFeedback ?? [];
  const changeRequests = reviewData.changeRequests ?? [];
  const shotAnnotations = reviewData.shotAnnotations ?? [];
  const projectTemplate = useMemo(() => getProjectNamingTemplate(namingTemplates), [namingTemplates]);
  const [templateValue, setTemplateValue] = useState(projectTemplate?.template ?? '');
  const [requestTarget, setRequestTarget] = useState('');
  const [requestType, setRequestType] = useState<ChangeRequest['type']>('character');
  const [requestAction, setRequestAction] = useState<ChangeRequest['action']>('redo');
  const [requestNote, setRequestNote] = useState('');
  const [requestDetails, setRequestDetails] = useState<RequestDetails>({});
  const [showImages, setShowImages] = useState(true);
  const [showVideos, setShowVideos] = useState(true);
  const [showSketches, setShowSketches] = useState(true);
  const [previewAsset, setPreviewAsset] = useState<{ label: string; type: 'image' | 'video'; url: string } | null>(null);
  const [annotationTarget, setAnnotationTarget] = useState<{
    shotNumber: number;
    assetType: ShotAnnotation['assetType'];
    assetLabel: string;
    imageUrl: string;
  } | null>(null);

  useEffect(() => {
    setTemplateValue(projectTemplate?.template ?? '');
  }, [projectTemplate?.template]);

  const upsertFeedback = (scope: DirectorFeedback['scope'], targetId: string, updates: Partial<DirectorFeedback>) => {
    setReviewData((prev) => upsertFeedbackEntry(prev, scope, targetId, { score: updates.score, note: updates.note }));
  };

  const getFeedback = (scope: DirectorFeedback['scope'], targetId: string) =>
    feedback.find((entry) => entry.scope === scope && entry.targetId === targetId);

  const getAnnotationForAsset = (shotNumber: number, assetType: ShotAnnotation['assetType']) =>
    shotAnnotations.find((annotation) => annotation.shotNumber === shotNumber && annotation.assetType === assetType);

  const getAffectedShotNumbers = (request: ChangeRequest) => matchAffectedShots(request, shotPrompts);

  const handleScoreChange =
    (scope: DirectorFeedback['scope'], targetId: string) => (score: number | undefined) => {
      if (score === undefined) return;
      upsertFeedback(scope, targetId, { score });
    };

  const characterOptions = useMemo(() => {
    const names = new Set<string>();
    storyBible.characters?.forEach((character) => {
      if (character.name) names.add(character.name);
    });
    references.forEach((ref) => {
      if (ref.type === 'character' && ref.name) names.add(ref.name);
    });
    shotPrompts.forEach((shot) => {
      shot.characters?.forEach((name) => {
        if (name) names.add(name);
      });
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [references, shotPrompts, storyBible.characters]);

  const environmentOptions = useMemo(() => {
    const names = new Set<string>();
    shotPrompts.forEach((shot) => {
      if (shot.environment) names.add(shot.environment);
    });
    references.forEach((ref) => {
      if (ref.type === 'environment' && ref.name) names.add(ref.name);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [references, shotPrompts]);

  const productOptions = useMemo(() => {
    const names = new Set<string>();
    shotPrompts.forEach((shot) => {
      shot.products?.forEach((name) => {
        if (name) names.add(name);
      });
    });
    references.forEach((ref) => {
      if ((ref.type === 'product' || ref.type === 'prop') && ref.name) names.add(ref.name);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [references, shotPrompts]);

  const suggestionOptions = useMemo(() => {
    if (requestType === 'environment') return environmentOptions;
    if (requestType === 'product' || requestType === 'brand') return productOptions;
    return characterOptions;
  }, [characterOptions, environmentOptions, productOptions, requestType]);

  const handleCreateChangeRequest = () => {
    const targetName = requestTarget.trim();
    if (!targetName) return;
    setReviewData((prev) => addChangeRequest(prev, { type: requestType, targetName, action: requestAction, note: requestNote, ...requestDetails }, shotPrompts).data);
    setRequestTarget('');
    setRequestNote('');
    setRequestDetails({});
  };

  const handleRemoveChangeRequest = (id: string) => {
    setReviewData((prev) => removeChangeRequest(prev, id));
  };

  const handleSaveNamingTemplate = () => {
    setNamingTemplates((prev) => setProjectNamingTemplate(prev, templateValue));
  };

  const handleSaveAnnotation = (dataUrl: string) => {
    if (!annotationTarget) return;
    setReviewData((prev) => saveShotAnnotation(prev, annotationTarget, dataUrl));
    setAnnotationTarget(null);
  };

  const conceptFeedback = getFeedback('concept', 'concept') || { score: 7, note: '' };
  const videoItems = mediaItems.filter((item) => item.type === 'video');
  const requestSummaries = changeRequests.map((request) => ({
    ...request,
    affectedShots: getAffectedShotNumbers(request),
  }));
  const activeAnnotation =
    annotationTarget && getAnnotationForAsset(annotationTarget.shotNumber, annotationTarget.assetType);
  const conceptAssets = [
    ...(storyBible.posterUrl
      ? [{ id: 'poster', label: 'Poster', kind: 'image' as const, type: 'image' as const, url: storyBible.posterUrl }]
      : []),
    ...references
      .filter((ref) => !!ref.imageUrl)
      .map((ref) => ({
        id: ref.id,
        label: ref.name || ref.type,
        kind: 'image' as const,
        type: 'image' as const,
        url: ref.imageUrl as string,
      })),
  ];

  const isAssetVisible = (asset: { kind: 'image' | 'video' | 'sketch' }) => {
    if (asset.kind === 'video') return showVideos;
    if (asset.kind === 'sketch') return showSketches;
    return showImages;
  };

  const renderAssetCard = (asset: ReviewAssetCard) => (
    <div key={asset.id} className="rounded-lg border border-line-strong/20 p-2">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[10px] uppercase tracking-[0.18em] text-fg-muted">{asset.label}</div>
        {asset.annotation && (
          <button
            className="text-[10px] uppercase tracking-[0.18em] text-accent hover:text-accent"
            onClick={() =>
              setAnnotationTarget({
                shotNumber: asset.annotation!.shotNumber,
                assetType: asset.annotation!.assetType,
                assetLabel: asset.annotation!.assetLabel,
                imageUrl: asset.url,
              })
            }
          >
            Annotate
          </button>
        )}
      </div>
      {asset.hasAnnotation && (
        <div className="mt-1 text-[10px] uppercase tracking-[0.18em] text-warn">Markup attached</div>
      )}
      {asset.type === 'video' ? (
        <video
          className="mt-2 h-36 w-full rounded-md bg-black object-cover cursor-pointer"
          src={asset.url}
          controls
          preload="metadata"
          onClick={() => setPreviewAsset(asset)}
        />
      ) : (
        <img
          className="mt-2 h-36 w-full rounded-md object-cover cursor-pointer"
          src={asset.url}
          alt={asset.label}
          loading="lazy"
          onClick={() => setPreviewAsset(asset)}
        />
      )}
    </div>
  );

  return (
    <div className="studio-workspace review-workspace h-full overflow-y-auto px-6 py-6">
      <ActionBar title={projectName || 'Director Review'} hint="Director page">
        <div className="text-xs text-fg-muted">
          Signed in as {resolveProfileName(profiles, activeProfileId || undefined)}
        </div>
      </ActionBar>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
        <span className="text-fg-muted uppercase tracking-[0.2em]">Assets</span>
        <button
          className={`rounded-full border px-3 py-1 ${showImages ? 'border-accent/40 bg-accent/10' : 'border-line-strong/30'}`}
          onClick={() => setShowImages((prev) => !prev)}
        >
          Images
        </button>
        <button
          className={`rounded-full border px-3 py-1 ${showVideos ? 'border-success/40 bg-success/10' : 'border-line-strong/30'}`}
          onClick={() => setShowVideos((prev) => !prev)}
        >
          Videos
        </button>
        <button
          className={`rounded-full border px-3 py-1 ${showSketches ? 'border-warn/40 bg-warn/10' : 'border-line-strong/30'}`}
          onClick={() => setShowSketches((prev) => !prev)}
        >
          Sketches
        </button>
      </div>

      <div className="mt-6 grid gap-5">
        <section className="app-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Concept Review</h2>
              <p className="text-xs text-fg-muted">Score the core concept and give improvement notes.</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-fg-muted">Score</span>
              <NumberBox
                className="app-input w-20 text-center text-sm"
                key="concept"
                min={1}
                max={10}
                value={conceptFeedback.score}
                onChange={handleScoreChange('concept', 'concept')}
              />
            </div>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-line-strong/20 p-3 text-sm text-fg-muted">
              <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">Summary</div>
              <p className="mt-2">{storyBible.logline || 'No logline yet.'}</p>
              {storyBible.selectedStyle && <p className="mt-2 text-xs text-fg-muted">Style: {storyBible.selectedStyle}</p>}
              {storyBible.targetAudience && (
                <p className="mt-1 text-xs text-fg-muted">Audience: {storyBible.targetAudience}</p>
              )}
            </div>
            <div>
              <textarea
                className="app-textarea text-sm"
                rows={4}
                placeholder="Concept improvements, changes, or guidance."
                value={conceptFeedback.note}
                onChange={(e) => upsertFeedback('concept', 'concept', { note: e.target.value })}
              />
            </div>
          </div>
          {conceptAssets.filter(isAssetVisible).length > 0 && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {conceptAssets.filter(isAssetVisible).map((asset) => renderAssetCard(asset))}
            </div>
          )}
        </section>

        <section className="app-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Character Change Requests</h2>
              <p className="text-xs text-fg-muted">
                Mark characters for redo/replace/remove and auto-flag all shots containing them.
              </p>
            </div>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-[140px_1fr_140px_1fr_120px]">
            <select
              className="app-select text-sm"
              value={requestType}
              onChange={(e) => setRequestType(e.target.value as ChangeRequest['type'])}
            >
              <option value="character">character</option>
              <option value="environment">environment</option>
              <option value="product">product</option>
              <option value="brand">brand</option>
            </select>
            <div>
              <input
                className="app-input text-sm"
                list="request-options"
                placeholder="Target name"
                value={requestTarget}
                onChange={(e) => setRequestTarget(e.target.value)}
              />
              <datalist id="request-options">
                {suggestionOptions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
            <select
              className="app-select text-sm"
              value={requestAction}
              onChange={(e) => setRequestAction(e.target.value as ChangeRequest['action'])}
            >
              <option value="redo">redo</option>
              <option value="replace">replace</option>
              <option value="remove">remove</option>
            </select>
            <input
              className="app-input text-sm"
              placeholder="Reason / direction"
              value={requestNote}
              onChange={(e) => setRequestNote(e.target.value)}
            />
            <button className="app-button border border-line-strong/40" onClick={handleCreateChangeRequest}>
              Add
            </button>
          </div>
          <details className="mt-3">
            <summary className="cursor-pointer text-xs text-fg-muted">Level, place, evidence, effect and fix (optional)</summary>
            <div className="mt-2 grid gap-3 md:grid-cols-[140px_1fr_1fr_1fr_1fr]">
              <select className="app-select text-sm" aria-label="Level" value={requestDetails.level ?? ''} onChange={(e) => setRequestDetails((prev) => ({ ...prev, level: (e.target.value || undefined) as RequestDetails['level'] }))}>
                <option value="">No level</option>
                {REQUEST_LEVELS.map((level) => <option key={level.id} value={level.id}>{level.label}</option>)}
              </select>
              {(['place', 'evidence', 'effect', 'fix'] as const).map((key) => (
                <input key={key} className="app-input text-sm" aria-label={key} placeholder={{ place: 'Place: scene or shot', evidence: 'Evidence: what you saw', effect: 'Effect: what it does', fix: 'Fix: what to do' }[key]} value={requestDetails[key] ?? ''} onChange={(e) => setRequestDetails((prev) => ({ ...prev, [key]: e.target.value }))} />
              ))}
            </div>
          </details>
          {requestSummaries.length > 0 && (
            <div className="mt-4 space-y-2">
              {requestSummaries.map((request) => (
                <div key={request.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line-strong/20 p-2 text-sm">
                  <div>
                    <span className="font-semibold">{request.type}</span> ·{' '}
                    <span className="font-semibold">{request.targetName}</span> ·{' '}
                    <span className="text-fg-muted">{request.action}</span>
                    {request.note && <span className="text-fg-muted"> · {request.note}</span>}
                    {requestDetailRows(request).map((row) => <div key={row.label} className="text-xs"><span className="text-fg-muted">{row.label}:</span> {row.text}</div>)}
                    {request.affectedShots.length > 0 && (
                      <div className="text-xs text-fg-muted">
                        Affects shots: {request.affectedShots.join(', ')}
                      </div>
                    )}
                  </div>
                  <button
                    className="text-xs text-danger hover:text-danger"
                    onClick={() => handleRemoveChangeRequest(request.id)}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="app-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Storyboard Review</h2>
              <p className="text-xs text-fg-muted">Rate each shot and leave targeted improvements.</p>
            </div>
            <div className="text-xs text-fg-muted">{shotPrompts.length} shots</div>
          </div>
          <div className="mt-4 grid gap-3">
            {shotPrompts.length === 0 && (
              <p className="text-sm text-fg-muted">No storyboard shots yet.</p>
            )}
            {shotPrompts.map((shot) => {
              const entry = getFeedback('shot', String(shot.shot)) || { score: 7, note: '' };
              const shotLock = collaborativeLocks.find(
                (lock) => lock.scope === 'storyboard_shot' && lock.key === String(shot.shot),
              );
              const shotChangeRequests = requestSummaries.filter((request) =>
                request.affectedShots.includes(shot.shot),
              );
              const missingKinds = missingShotAssets(shot);
              const imageAnnotation = getAnnotationForAsset(shot.shot, 'image');
              const sketchAnnotation = getAnnotationForAsset(shot.shot, 'sketch');
              const startFrameAnnotation = getAnnotationForAsset(shot.shot, 'start_frame');
              const endFrameAnnotation = getAnnotationForAsset(shot.shot, 'end_frame');
              const annotationAssets = shotAnnotations
                .filter((annotation) => annotation.shotNumber === shot.shot && annotation.imageUrl)
                .map((annotation) => ({
                  id: `${annotation.id}-markup`,
                  label: `Markup · ${annotation.assetLabel}`,
                  kind: 'image' as const,
                  type: 'image' as const,
                  url: annotation.imageUrl as string,
                }));
              const shotAssets = [
                ...(shot.imageUrl
                  ? [
                      {
                        id: `${shot.shot}-image`,
                        label: 'Image',
                        kind: 'image' as const,
                        type: 'image' as const,
                        url: shot.imageUrl,
                        annotation: {
                          shotNumber: shot.shot,
                          assetType: 'image' as const,
                          assetLabel: 'Image',
                        },
                        hasAnnotation: Boolean(imageAnnotation),
                      },
                    ]
                  : []),
                ...(shot.sketchUrl
                  ? [
                      {
                        id: `${shot.shot}-sketch`,
                        label: 'Sketch',
                        kind: 'sketch' as const,
                        type: 'image' as const,
                        url: shot.sketchUrl,
                        annotation: {
                          shotNumber: shot.shot,
                          assetType: 'sketch' as const,
                          assetLabel: 'Sketch',
                        },
                        hasAnnotation: Boolean(sketchAnnotation),
                      },
                    ]
                  : []),
                ...(shot.startFrameUrl
                  ? [
                      {
                        id: `${shot.shot}-start-frame`,
                        label: 'Start Frame',
                        kind: 'image' as const,
                        type: 'image' as const,
                        url: shot.startFrameUrl,
                        annotation: {
                          shotNumber: shot.shot,
                          assetType: 'start_frame' as const,
                          assetLabel: 'Start Frame',
                        },
                        hasAnnotation: Boolean(startFrameAnnotation),
                      },
                    ]
                  : []),
                ...(shot.endFrameUrl
                  ? [
                      {
                        id: `${shot.shot}-end-frame`,
                        label: 'End Frame',
                        kind: 'image' as const,
                        type: 'image' as const,
                        url: shot.endFrameUrl,
                        annotation: {
                          shotNumber: shot.shot,
                          assetType: 'end_frame' as const,
                          assetLabel: 'End Frame',
                        },
                        hasAnnotation: Boolean(endFrameAnnotation),
                      },
                    ]
                  : []),
                ...(shot.videoUrl
                  ? [
                      {
                        id: `${shot.shot}-video`,
                        label: 'Video',
                        kind: 'video' as const,
                        type: 'video' as const,
                        url: shot.videoUrl,
                      },
                    ]
                  : []),
                ...(shot.motionReferenceUrl ? [
                  {
                    id: `${shot.shot}-motion`,
                    label: 'Motion Ref',
                    kind: 'video' as const,
                    type: 'video' as const,
                    url: shot.motionReferenceUrl,
                  },
                ] : []),
                ...(shot.openPoseSourceUrl ? [
                  {
                    id: `${shot.shot}-pose-source`,
                    label: 'OpenPose Src',
                    kind: 'image' as const,
                    type: 'image' as const,
                    url: shot.openPoseSourceUrl,
                  },
                ] : []),
                ...(shot.openPoseReferenceUrl ? [
                  {
                    id: `${shot.shot}-pose-ref`,
                    label: 'OpenPose Ref',
                    kind: 'image' as const,
                    type: 'image' as const,
                    url: shot.openPoseReferenceUrl,
                  },
                ] : []),
                ...annotationAssets,
              ];
              return (
                <div key={shot.shot} className="rounded-xl border border-line-strong/20 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-sm font-semibold">Shot {shot.shot}</div>
                        {shotLock && (
                          <span className="rounded-full border border-warn/30 bg-warn/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.16em] text-warn">
                            Locked by {shotLock.claimedBy.name}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-fg-muted">{shot.description || shot.prompt}</p>
                      {shotChangeRequests.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {shotChangeRequests.map((request) => (
                            <span
                              key={request.id}
                              className="rounded-full border border-warn/40 bg-warn/10 px-2 py-0.5 text-[10px] text-warn"
                            >
                              {request.action} {request.targetName}
                            </span>
                          ))}
                        </div>
                      )}
                      {missingKinds.length > 0 && (
                        <div className="mt-2 text-xs text-danger">
                          Missing: {missingKinds.join(', ')}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-fg-muted">Score</span>
                      <NumberBox
                        className="app-input w-20 text-center text-sm"
                        key={`shot-${String(shot.shot)}`}
                        min={1}
                        max={10}
                        value={entry.score}
                        onChange={handleScoreChange('shot', String(shot.shot))}
                      />
                    </div>
                  </div>
                  <textarea
                    className="app-textarea mt-3 text-sm"
                    rows={3}
                    placeholder="Shot improvements or change requests."
                    value={entry.note}
                    onChange={(e) => upsertFeedback('shot', String(shot.shot), { note: e.target.value })}
                  />
                  {shotAssets.filter(isAssetVisible).length > 0 && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {shotAssets.filter(isAssetVisible).map((asset) => renderAssetCard(asset))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="app-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Video Review</h2>
              <p className="text-xs text-fg-muted">Rate each video output and list improvements.</p>
            </div>
            <div className="text-xs text-fg-muted">{videoItems.length} videos</div>
          </div>
          <div className="mt-4 grid gap-3">
            {videoItems.length === 0 && (
              <p className="text-sm text-fg-muted">No videos available yet.</p>
            )}
            {videoItems.map((video) => {
              const entry = getFeedback('video', video.id) || { score: 7, note: '' };
              return (
                <div key={video.id} className="rounded-xl border border-line-strong/20 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold">{video.name}</div>
                      <p className="text-xs text-fg-muted">{video.source} · {video.duration ?? 0}s</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-fg-muted">Score</span>
                      <NumberBox
                        className="app-input w-20 text-center text-sm"
                        key={`video-${video.id}`}
                        min={1}
                        max={10}
                        value={entry.score}
                        onChange={handleScoreChange('video', video.id)}
                      />
                    </div>
                  </div>
                  <textarea
                    className="app-textarea mt-3 text-sm"
                    rows={3}
                    placeholder="Video improvements or change requests."
                    value={entry.note}
                    onChange={(e) => upsertFeedback('video', video.id, { note: e.target.value })}
                  />
                  {showVideos && video.url && (
                    <video
                      className="mt-3 h-48 w-full rounded-md bg-black object-cover"
                      src={video.url}
                      controls
                      preload="metadata"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="app-card p-4">
          <h2 className="text-lg font-semibold">Artist Naming Convention</h2>
          <p className="mt-2 text-xs text-fg-muted">
            Tokens: &#123;project&#125; &#123;type&#125; &#123;name&#125; &#123;scene&#125; &#123;shot&#125; &#123;user&#125; &#123;date:YYYYMMDD&#125; &#123;version&#125;
          </p>
          <div className="mt-3 grid gap-2 md:grid-cols-[1fr_220px]">
            <input
              className="app-input text-sm"
              placeholder="{project}_{type}_{date:YYYYMMDD}_v{version}"
              value={templateValue}
              onChange={(e) => setTemplateValue(e.target.value)}
            />
            <button className="app-button border border-line-strong/40" onClick={handleSaveNamingTemplate}>
              Save template
            </button>
          </div>
          <div className="mt-2 rounded-lg border border-line-strong/20 p-2 text-xs text-fg-muted">
            Preview:{' '}
            {renderNamingTemplate(templateValue || '{project}_{type}_{date:YYYYMMDD}_v{version}', {
              project: projectName || 'project',
              type: 'video',
              name: 'example',
              scene: 1,
              shot: 1,
              user: resolveProfileName(profiles, activeProfileId || undefined),
              version: 1,
              date: new Date(),
            })}
          </div>
        </section>
      </div>

      {previewAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
          onClick={() => setPreviewAsset(null)}
        >
          <div className="app-card w-full max-w-5xl p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">{previewAsset.label}</div>
              <button className="app-button" onClick={() => setPreviewAsset(null)}>
                Close
              </button>
            </div>
            <div className="mt-3">
              {previewAsset.type === 'video' ? (
                <video className="w-full max-h-[70vh] rounded-md bg-black" src={previewAsset.url} controls autoPlay />
              ) : (
                <img className="w-full max-h-[70vh] rounded-md object-contain" src={previewAsset.url} alt={previewAsset.label} />
              )}
            </div>
          </div>
        </div>
      )}

      {annotationTarget && (
        <AnnotationModal
          isOpen={!!annotationTarget}
          title={`Shot ${annotationTarget.shotNumber} · ${annotationTarget.assetLabel}`}
          imageUrl={annotationTarget.imageUrl}
          initialMarkupUrl={activeAnnotation?.imageUrl || null}
          onClose={() => setAnnotationTarget(null)}
          onSave={handleSaveAnnotation}
        />
      )}
    </div>
  );
};

export default ReviewWorkspace;
