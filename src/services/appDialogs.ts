/**
 * In-app notices and confirmations.
 *
 * A native alert() or confirm() blocks the renderer: while one is open every
 * agent call over MCP or REST times out. These helpers show the same message
 * in the app's own overlay (AppDialogHost) and never block.
 *
 *   notify('Saved.')                         a notice that needs no answer
 *   if (!(await confirmAction('Delete?')))   a yes/no question
 *   const name = await promptText('Name:')   a one-line text answer, or null
 */

export type NoticeTone = 'info' | 'success' | 'warning' | 'error';

export type NoticeAction = { label: string; onSelect: () => void };

export type AppNotice = {
  id: string;
  message: string;
  tone: NoticeTone;
  /** Stays until dismissed. Errors and warnings are sticky unless told otherwise. */
  sticky: boolean;
  actions: NoticeAction[];
  createdAt: number;
  /** Notices that share a key replace each other: the newest one about an action is the only one left (APP-727). */
  key?: string;
};

export type AppConfirmation = {
  id: string;
  title?: string;
  message: string;
  confirmLabel: string;
  /** A second yes, between Cancel and the confirm button. */
  extraLabel?: string;
  cancelLabel: string;
  danger: boolean;
  /** Present for a text question (promptText): the box shows one text field. */
  input?: { defaultValue: string; placeholder: string };
  createdAt: number;
};

export type AppDialogState = { notices: AppNotice[]; confirmations: AppConfirmation[] };

export const MAX_VISIBLE_NOTICES = 4;
/** The log of notices keeps this many, newest last, so a message that faded away can still be read (audit A-019). */
export const MAX_LOGGED_NOTICES = 200;
export const NOTICE_AUTO_DISMISS_MS = 7000;

type Listener = (state: AppDialogState) => void;

let notices: AppNotice[] = [];
let confirmations: AppConfirmation[] = [];
const resolvers = new Map<string, (value: boolean, text?: string) => void>();
const listeners = new Set<Listener>();
let counter = 0;

export type LoggedNotice = { id: string; message: string; tone: NoticeTone; at: number; count: number };
let noticeLog: LoggedNotice[] = [];
const logListeners = new Set<() => void>();
const emitLog = () => logListeners.forEach((listener) => listener());
const logNotice = (message: string, tone: NoticeTone) => {
  const last = noticeLog[noticeLog.length - 1];
  noticeLog = last && last.message === message && last.tone === tone
    ? [...noticeLog.slice(0, -1), { ...last, at: Date.now(), count: last.count + 1 }]
    : [...noticeLog, { id: nextId('log'), message, tone, at: Date.now(), count: 1 }].slice(-MAX_LOGGED_NOTICES);
  emitLog();
};
/** The notices shown so far, oldest first. */
export const getNoticeLog = (): LoggedNotice[] => noticeLog;
export const clearNoticeLog = () => { noticeLog = []; emitLog(); };
export const subscribeNoticeLog = (listener: () => void) => { logListeners.add(listener); return () => { logListeners.delete(listener); }; };

const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter += 1)}`;
const snapshot = (): AppDialogState => ({ notices, confirmations });
const emit = () => {
  const state = snapshot();
  listeners.forEach((listener) => listener(state));
};

/** Guess the tone from the wording, for call sites that used to be a plain alert(). */
export const inferNoticeTone = (message: string): NoticeTone => {
  if (/\b(fail(ed|ure)?|error|could not|couldn't|cannot|can't|denied|invalid|blocked|no longer)\b/i.test(message)) return 'error';
  if (/\b(warning|first|select|choose|unlock|no unlocked|not found|has no|please)\b/i.test(message)) return 'warning';
  return 'info';
};

export const notify = (
  message: unknown,
  options: { tone?: NoticeTone; sticky?: boolean; actions?: NoticeAction[]; key?: string } = {},
): string => {
  const text = String(message ?? '').trim();
  const tone = options.tone || inferNoticeTone(text);
  if (text) logNotice(text, tone);
  // A warning stays until closed, so one about an action that has since been retried would sit under the newer result. A key lets the newest replace the older ones.
  if (options.key) {
    const stale = notices.filter((notice) => notice.key === options.key && !(notice.message === text && notice.tone === tone));
    if (stale.length > 0) { notices = notices.filter((notice) => !stale.includes(notice)); }
  }
  // The same message twice in a row (a failing action clicked again) refreshes the notice instead of stacking.
  const duplicate = notices.find((notice) => notice.message === text && notice.tone === tone);
  if (duplicate) {
    notices = [...notices.filter((notice) => notice.id !== duplicate.id), { ...duplicate, createdAt: Date.now(), ...(options.actions ? { actions: options.actions } : {}) }];
    emit();
    return duplicate.id;
  }
  const notice: AppNotice = {
    id: nextId('notice'),
    message: text,
    tone,
    sticky: options.sticky ?? (tone === 'error' || tone === 'warning' || Boolean(options.actions?.length)),
    actions: options.actions || [],
    createdAt: Date.now(),
    ...(options.key ? { key: options.key } : {}),
  };
  notices = [...notices, notice].slice(-MAX_VISIBLE_NOTICES);
  emit();
  return notice.id;
};

/** The one open "removed" notice. It is closed when another project opens, so its Undo can never put something into the wrong project. */
export const REMOVED_NOTICE_KEY = 'removed-undo';
/** Says that something was removed and offers to put it back. */
export const notifyRemoved = (message: string, undo: () => void): string => {
  const id: string = notify(message, { tone: 'info', key: REMOVED_NOTICE_KEY, actions: [{ label: 'Undo', onSelect: () => { undo(); dismissNotice(id); } }] });
  return id;
};

/** Removes every notice that carries this key (a batch's finish notice when the next batch starts). */
export const dismissNoticesByKey = (key: string) => {
  if (!notices.some((notice) => notice.key === key)) return;
  notices = notices.filter((notice) => notice.key !== key);
  emit();
};

export const dismissNotice = (id: string) => {
  if (!notices.some((notice) => notice.id === id)) return;
  notices = notices.filter((notice) => notice.id !== id);
  emit();
};

/**
 * Ask a yes/no question without blocking the app. Resolves true on confirm,
 * false on cancel. With no host mounted (a page that never renders one) it
 * falls back to the native dialog so the question is never lost.
 */
export const confirmAction = (
  message: unknown,
  options: { title?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean } = {},
): Promise<boolean> => {
  const text = String(message ?? '').trim();
  if (listeners.size === 0) {
    const native = typeof window !== 'undefined' ? window.confirm : undefined;
    return Promise.resolve(typeof native === 'function' ? native.call(window, text) : false);
  }
  const confirmation: AppConfirmation = {
    id: nextId('confirm'),
    title: options.title,
    message: text,
    confirmLabel: options.confirmLabel || 'Continue',
    cancelLabel: options.cancelLabel || 'Cancel',
    danger: Boolean(options.danger),
    createdAt: Date.now(),
  };
  confirmations = [...confirmations, confirmation];
  return new Promise<boolean>((resolve) => {
    resolvers.set(confirmation.id, resolve);
    emit();
  });
};

/**
 * A question with a second way to say yes ("Add" beside "Replace"). Resolves 'confirm', 'extra' or 'cancel'.
 * It starts on Cancel when one of the answers removes something.
 */
export const chooseAction = (
  message: unknown,
  options: { title?: string; confirmLabel: string; extraLabel: string; cancelLabel?: string; danger?: boolean },
): Promise<'confirm' | 'extra' | 'cancel'> => {
  if (listeners.size === 0) return Promise.resolve('cancel');
  const confirmation: AppConfirmation = {
    id: nextId('choose'),
    title: options.title,
    message: String(message ?? '').trim(),
    confirmLabel: options.confirmLabel,
    extraLabel: options.extraLabel,
    cancelLabel: options.cancelLabel || 'Cancel',
    danger: Boolean(options.danger),
    createdAt: Date.now(),
  };
  confirmations = [...confirmations, confirmation];
  return new Promise((resolve) => {
    resolvers.set(confirmation.id, (value, answer) => resolve(!value ? 'cancel' : answer === 'extra' ? 'extra' : 'confirm'));
    emit();
  });
};

/**
 * Ask for one line of text without blocking the app. Resolves the text as
 * typed (it may be empty) on confirm and null on cancel, like window.prompt.
 */
export const promptText = (
  message: unknown,
  options: { title?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string; cancelLabel?: string } = {},
): Promise<string | null> => {
  const text = String(message ?? '').trim();
  if (listeners.size === 0) {
    const native = typeof window !== 'undefined' ? window.prompt : undefined;
    return Promise.resolve(typeof native === 'function' ? native.call(window, text, options.defaultValue ?? '') : null);
  }
  const confirmation: AppConfirmation = {
    id: nextId('prompt'),
    title: options.title,
    message: text,
    confirmLabel: options.confirmLabel || 'OK',
    cancelLabel: options.cancelLabel || 'Cancel',
    danger: false,
    input: { defaultValue: options.defaultValue ?? '', placeholder: options.placeholder ?? '' },
    createdAt: Date.now(),
  };
  confirmations = [...confirmations, confirmation];
  return new Promise<string | null>((resolve) => {
    resolvers.set(confirmation.id, (value, answer) => resolve(value ? answer ?? '' : null));
    emit();
  });
};

/** Answer an open question. `text` is the typed answer for a text question. */
export const answerConfirmation = (id: string, value: boolean, text?: string): boolean => {
  const resolve = resolvers.get(id);
  if (!resolve) return false;
  resolvers.delete(id);
  confirmations = confirmations.filter((confirmation) => confirmation.id !== id);
  emit();
  resolve(value, text);
  return true;
};

export const getDialogState = (): AppDialogState => snapshot();

/** What an agent sees while a question waits for the user. */
export const getPendingConfirmations = () =>
  confirmations.map(({ id, title, message, confirmLabel, cancelLabel, input }) => ({ id, title, message, confirmLabel, cancelLabel, ...(input ? { expectsText: true } : {}) }));

export const subscribeDialogs = (listener: Listener) => {
  listeners.add(listener);
  listener(snapshot());
  return () => {
    listeners.delete(listener);
  };
};

/** Test helper: drop everything and answer open questions with "cancel". */
export const resetDialogsForTest = () => {
  Array.from(resolvers.keys()).forEach((id) => answerConfirmation(id, false));
  notices = [];
  confirmations = [];
  listeners.clear();
};
