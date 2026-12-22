// Extracted from ProjectHubWorkspace.tsx (audit A-007, L-19): the state and handlers of the Team step (collaborators, chat, meeting and storage links, cloud sync folder). Moved as written, no behaviour change.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
    ProjectChatAttachment,
    ProjectCollaboratorRole,
    ProjectMeetingProvider,
    ProjectStorageProvider,
    ProjectSyncConfig,
} from '../../types';
import type { ProjectHubWorkspaceProps } from './types';
import { selectProjectFolder } from '../../services/projectService';
import { fileToBase64 } from '../../utils/helpers';
import { notifyRemoved } from '../../services/appDialogs';
import { takeOut } from '../../utils/removed';
import { isPathWithinRoot } from './formatting';

type TeamPhaseInputs = Pick<ProjectHubWorkspaceProps, 'projectPath' | 'projectSync' | 'setProjectSync' | 'projectCollaboration' | 'setProjectCollaboration' | 'activeProfileName'>;

export function useTeamPhase({ projectPath, projectSync, setProjectSync, projectCollaboration, setProjectCollaboration, activeProfileName }: TeamPhaseInputs) {
    const [newCollaboratorName, setNewCollaboratorName] = useState('');
    const [newCollaboratorRole, setNewCollaboratorRole] = useState<ProjectCollaboratorRole>('editor');
    const [activeChatThreadId, setActiveChatThreadId] = useState('project');
    const [chatMessage, setChatMessage] = useState('');
    const [chatAttachments, setChatAttachments] = useState<ProjectChatAttachment[]>([]);
    const [meetingProvider, setMeetingProvider] = useState<ProjectMeetingProvider>('google-meet');
    const [meetingLabel, setMeetingLabel] = useState('');
    const [meetingUrl, setMeetingUrl] = useState('');
    const [storageProvider, setStorageProvider] = useState<ProjectStorageProvider>('one-drive');
    const [storageLabel, setStorageLabel] = useState('');
    const [storageUrl, setStorageUrl] = useState('');

    const chatFileInputRef = useRef<HTMLInputElement>(null);

    const collaborators = projectCollaboration?.collaborators || [];
    const chatThreads = projectCollaboration?.chatThreads || [];
    const meetingLinks = projectCollaboration?.meetingLinks || [];
    const storageLinks = projectCollaboration?.storageLinks || [];
    const activeChatThread = useMemo(() => {
        const current = chatThreads.find(thread => thread.id === activeChatThreadId);
        if (current) return current;
        return {
            id: 'project',
            title: 'Project',
            scope: 'project' as const,
            messages: [],
        };
    }, [chatThreads, activeChatThreadId]);
    const chatMessages = activeChatThread.messages || [];
    const canSelectSyncFolder = typeof window !== 'undefined' && !!window.electron?.project;
    const isSyncConfigured = !!projectSync.provider;
    const isInSyncRoot = isPathWithinRoot(projectSync.rootPath, projectPath);
    const syncProviderLabel = projectSync.provider === 'dropbox'
        ? 'Dropbox'
        : projectSync.provider === 'google-drive'
            ? 'Google Drive'
            : 'Not configured';

    const addCollaborator = () => {
        const name = newCollaboratorName.trim();
        if (!name) return;
        setProjectCollaboration(prev => ({
            ...prev,
            collaborators: [
                ...(prev.collaborators || []),
                {
                    id: `collab-${Date.now()}`,
                    name,
                    role: newCollaboratorRole,
                },
            ],
        }));
        setNewCollaboratorName('');
    };

    const updateCollaborator = (id: string, updates: Partial<{ name: string; role: ProjectCollaboratorRole }>) => {
        setProjectCollaboration(prev => ({
            ...prev,
            collaborators: (prev.collaborators || []).map(collab =>
                collab.id === id ? { ...collab, ...updates } : collab
            ),
        }));
    };

    const removeCollaborator = (id: string) => {
        const removed = takeOut(collaborators, id);
        setProjectCollaboration(prev => ({
            ...prev,
            collaborators: (prev.collaborators || []).filter(collab => collab.id !== id),
        }));
        if (removed.item) notifyRemoved(`${removed.item.name || 'Collaborator'} removed from the team.`, () => setProjectCollaboration(prev => ({ ...prev, collaborators: removed.putBack(prev.collaborators || []) })));
    };

    const toMentionKey = (value: string) => {
        return value.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '');
    };

    const mentionLookup = useMemo(() => {
        const map = new Map<string, string>();
        collaborators.forEach(collab => {
            if (!collab.name) return;
            const key = toMentionKey(collab.name);
            if (key) {
                map.set(key, collab.name);
            }
        });
        return map;
    }, [collaborators]);

    const resolveMentionMatch = (token: string) => {
        if (!token.startsWith('@')) return null;
        const key = toMentionKey(token.replace(/^@/, ''));
        if (!key) return null;
        if (mentionLookup.has(key)) return mentionLookup.get(key) || null;
        for (const [mentionKey, name] of mentionLookup.entries()) {
            if (mentionKey.startsWith(key)) return name;
        }
        return null;
    };

    const renderChatMessageBody = (body: string) => {
        const tokens = body.split(/(\s+)/);
        return tokens.map((token, index) => {
            const match = resolveMentionMatch(token);
            if (match) {
                return (
                    <span key={`${token}-${index}`} className="text-accent font-semibold" title={match}>
                        {token}
                    </span>
                );
            }
            return <span key={`${token}-${index}`}>{token}</span>;
        });
    };

    const mentionSuggestions = useMemo(() => {
        const parts = chatMessage.split(/\s+/);
        const lastToken = parts[parts.length - 1] || '';
        if (!lastToken.startsWith('@')) return [];
        const key = toMentionKey(lastToken.replace(/^@/, ''));
        if (!key) return [];
        const matches: string[] = [];
        mentionLookup.forEach((name, mentionKey) => {
            if (mentionKey.startsWith(key)) {
                matches.push(name);
            }
        });
        return matches.slice(0, 5);
    }, [chatMessage, mentionLookup]);

    const insertMention = (name: string) => {
        const parts = chatMessage.split(/\s+/);
        parts[parts.length - 1] = `@${toMentionKey(name)}`;
        setChatMessage(`${parts.join(' ')} `);
    };

    const ensureChatThread = (threadId: string, scope: 'project' | 'shot', shot?: number) => {
        setProjectCollaboration(prev => {
            const threads = prev.chatThreads || [];
            if (threads.find(thread => thread.id === threadId)) {
                return prev;
            }
            const title = scope === 'project' ? 'Project' : `Shot ${shot || ''}`.trim();
            return {
                ...prev,
                chatThreads: [
                    ...threads,
                    {
                        id: threadId,
                        title,
                        scope,
                        shot,
                        messages: [],
                    },
                ],
            };
        });
    };

    const handleSelectChatThread = (value: string) => {
        if (value === 'project') {
            ensureChatThread('project', 'project');
            setActiveChatThreadId('project');
            return;
        }
        if (value.startsWith('shot-')) {
            const shotNumber = Number(value.replace('shot-', ''));
            if (Number.isFinite(shotNumber)) {
                ensureChatThread(value, 'shot', shotNumber);
                setActiveChatThreadId(value);
                return;
            }
        }
        setActiveChatThreadId(value);
    };

    const handleChatAttachmentUpload = async (files: FileList | null) => {
        if (!files || files.length === 0) return;
        const additions = await Promise.all(
            Array.from(files).map(async (file, index) => {
                const base64 = await fileToBase64(file);
                const mime = file.type || 'application/octet-stream';
                return {
                    id: `chat-attach-${Date.now()}-${index}`,
                    name: file.name,
                    mime,
                    size: file.size,
                    url: `data:${mime};base64,${base64}`,
                } as ProjectChatAttachment;
            })
        );
        setChatAttachments(prev => [...prev, ...additions]);
    };

    const removeChatAttachment = (id: string) => {
        setChatAttachments(prev => prev.filter(item => item.id !== id));
    };

    const extractMentions = (body: string) => {
        const mentions = new Set<string>();
        body.split(/\s+/).forEach(token => {
            if (!token.startsWith('@')) return;
            const match = resolveMentionMatch(token);
            if (match) mentions.add(match);
        });
        return Array.from(mentions);
    };

    const handleSendChatMessage = () => {
        const trimmed = chatMessage.trim();
        if (!trimmed && chatAttachments.length === 0) return;
        const authorName = activeProfileName?.trim() || 'Unknown';
        const message = {
            id: `chat-msg-${Date.now()}`,
            authorName,
            body: trimmed,
            createdAt: new Date().toISOString(),
            attachments: chatAttachments.length > 0 ? chatAttachments : undefined,
            mentions: trimmed ? extractMentions(trimmed) : [],
        };
        setProjectCollaboration(prev => {
            const threads = prev.chatThreads || [];
            const targetId = activeChatThreadId || 'project';
            const threadIndex = threads.findIndex(thread => thread.id === targetId);
            if (threadIndex === -1) {
                const scope = (targetId === 'project' ? 'project' : 'shot') as 'project' | 'shot';
                const shot = scope === 'shot' ? Number(targetId.replace('shot-', '')) : undefined;
                const nextThread = {
                    id: targetId,
                    title: scope === 'project' ? 'Project' : `Shot ${shot || ''}`.trim(),
                    scope,
                    shot,
                    messages: [message],
                };
                return { ...prev, chatThreads: [...threads, nextThread] };
            }
            const nextThreads = threads.map((thread, index) => index === threadIndex
                ? { ...thread, messages: [...(thread.messages || []), message] }
                : thread
            );
            return { ...prev, chatThreads: nextThreads };
        });
        setChatMessage('');
        setChatAttachments([]);
    };

    const addMeetingLink = () => {
        const url = meetingUrl.trim();
        if (!url) return;
        const label = meetingLabel.trim();
        setProjectCollaboration(prev => ({
            ...prev,
            meetingLinks: [
                ...(prev.meetingLinks || []),
                {
                    id: `meeting-${Date.now()}`,
                    provider: meetingProvider,
                    url,
                    label: label || undefined,
                    createdAt: new Date().toISOString(),
                },
            ],
        }));
        setMeetingUrl('');
        setMeetingLabel('');
    };

    const removeMeetingLink = (id: string) => {
        const removed = takeOut(projectCollaboration?.meetingLinks || [], id);
        setProjectCollaboration(prev => ({
            ...prev,
            meetingLinks: (prev.meetingLinks || []).filter(link => link.id !== id),
        }));
        if (removed.item) notifyRemoved('Meeting link removed.', () => setProjectCollaboration(prev => ({ ...prev, meetingLinks: removed.putBack(prev.meetingLinks || []) })));
    };

    const addStorageLink = () => {
        const url = storageUrl.trim();
        if (!url) return;
        const label = storageLabel.trim();
        setProjectCollaboration(prev => ({
            ...prev,
            storageLinks: [
                ...(prev.storageLinks || []),
                {
                    id: `storage-${Date.now()}`,
                    provider: storageProvider,
                    url,
                    label: label || undefined,
                    createdAt: new Date().toISOString(),
                },
            ],
        }));
        setStorageUrl('');
        setStorageLabel('');
    };

    const removeStorageLink = (id: string) => {
        const removed = takeOut(projectCollaboration?.storageLinks || [], id);
        setProjectCollaboration(prev => ({
            ...prev,
            storageLinks: (prev.storageLinks || []).filter(link => link.id !== id),
        }));
        if (removed.item) notifyRemoved('Storage link removed.', () => setProjectCollaboration(prev => ({ ...prev, storageLinks: removed.putBack(prev.storageLinks || []) })));
    };

    const formatMeetingProvider = (provider: ProjectMeetingProvider) => {
        if (provider === 'google-meet') return 'Google Meet';
        if (provider === 'microsoft-teams') return 'Microsoft Teams';
        return 'Zoom';
    };

    const formatStorageProvider = (provider: ProjectStorageProvider) => {
        if (provider === 'google-drive') return 'Google Drive';
        if (provider === 'one-drive') return 'OneDrive';
        if (provider === 'dropbox') return 'Dropbox';
        return 'Shared Link';
    };

    useEffect(() => {
        setActiveChatThreadId('project');
        ensureChatThread('project', 'project');
        setChatMessage('');
        setChatAttachments([]);
    }, [projectPath]);

    const handleSyncProviderChange = (value: string) => {
        setProjectSync(prev => ({
            ...prev,
            provider: value ? (value as ProjectSyncConfig['provider']) : undefined,
        }));
    };

    const handlePickSyncFolder = async () => {
        if (!canSelectSyncFolder) return;
        const folder = await selectProjectFolder();
        if (!folder) return;
        setProjectSync(prev => ({ ...prev, rootPath: folder }));
    };

    return {
        activeChatThreadId, addCollaborator, addMeetingLink, addStorageLink, canSelectSyncFolder, chatAttachments, chatFileInputRef,
        chatMessage, chatMessages, collaborators, formatMeetingProvider, formatStorageProvider, handleChatAttachmentUpload,
        handlePickSyncFolder, handleSelectChatThread, handleSendChatMessage, handleSyncProviderChange, insertMention,
        isInSyncRoot, isSyncConfigured, meetingLabel, meetingLinks, meetingProvider, meetingUrl, mentionSuggestions,
        newCollaboratorName, newCollaboratorRole, removeChatAttachment, removeCollaborator, removeMeetingLink,
        removeStorageLink, renderChatMessageBody, setChatMessage, setMeetingLabel, setMeetingProvider, setMeetingUrl,
        setNewCollaboratorName, setNewCollaboratorRole, setStorageLabel, setStorageProvider, setStorageUrl,
        storageLabel, storageLinks, storageProvider, storageUrl, updateCollaborator,
        // Kept as the three labels (a plain return would widen it to string).
        syncProviderLabel: syncProviderLabel as 'Dropbox' | 'Google Drive' | 'Not configured',
    };
}
