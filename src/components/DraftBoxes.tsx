/**
 * Boxes that keep exactly what you type and tidy it only when you leave them (audit WP-30: F-0017, F-0070, F-0079).
 * The saved value may be a cleaned form of the text (a list, a trimmed line, a number inside limits); it is never written back under the user's hands.
 * A box that waits before it saves also saves when it is left and when it goes away. Give a box a `key` that names what it edits (the item, the series),
 * so that waiting text is saved there and nowhere else.
 */
import React, { useEffect, useRef, useState } from 'react';

/** `parse` and `finish` answer this when the text is not a value yet (an empty or unfinished number). */
export const HOLD: unique symbol = Symbol('hold');
type Held = typeof HOLD;

type DraftOptions<T> = {
  value: T;
  onChange: (next: T) => void;
  format: (value: T) => string;
  /** The value of the text while it is typed. */
  parse: (text: string) => T | Held;
  /** The value of the text when the box is left. */
  finish?: (text: string) => T | Held;
  /** True when the text already stands for this value, so the box keeps the text. */
  same?: (text: string, value: T) => boolean;
  /** What the box shows after it is left. */
  tidy?: (text: string) => string;
  /** Milliseconds without typing before the value is saved; 0 saves at every key. */
  delay?: number;
};

export const useDraftText = <T,>({ value, onChange, format, parse, finish = parse, same, tidy, delay = 0 }: DraftOptions<T>) => {
  const equal = same ?? ((text: string, other: T) => { const own = parse(text); return own !== HOLD && format(own) === format(other); });
  const shown = format(value);
  const [text, setText] = useState(shown);
  const now = useRef(text);
  const waiting = useRef<{ value: T } | null>(null);
  /** What this box saved and has not seen come back yet: a store that is slow must not put an older text into the box. */
  const sent = useRef<T[]>([]);
  const typed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const latest = useRef({ value, onChange, finish, format, tidy });
  latest.current = { value, onChange, finish, format, tidy };

  const save = () => {
    clearTimeout(timer.current);
    const out = waiting.current;
    if (!out) return;
    waiting.current = null;
    sent.current.push(out.value);
    latest.current.onChange(out.value);
  };
  /** The text is settled: its value is saved, also when it could not be saved while typing (a number outside its limits). */
  const settle = (): T => {
    const { value: current, finish: last, format: write } = latest.current;
    if (!typed.current) return current;
    typed.current = false;
    const out = last(now.current);
    const known = waiting.current?.value ?? (sent.current.length ? sent.current[sent.current.length - 1] : current);
    if (out !== HOLD && write(out) !== write(known)) waiting.current = { value: out };
    save();
    return out === HOLD ? current : out;
  };
  useEffect(() => {
    const echo = sent.current.findIndex((entry) => equal(format(entry), value));
    if (echo >= 0) { sent.current.splice(0, echo + 1); return; }
    if (waiting.current || equal(now.current, value)) return;
    typed.current = false;
    now.current = shown;
    setText(shown);
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  // A box that waits saves when it goes away. One that saves at every key has nothing waiting; an unfinished number is not written anywhere else then.
  useEffect(() => () => { if (delay) settle(); else save(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (raw: string) => {
    now.current = raw;
    typed.current = true;
    setText(raw);
    clearTimeout(timer.current);
    const out = parse(raw);
    if (out === HOLD) { waiting.current = null; return; }
    waiting.current = { value: out };
    if (delay) timer.current = setTimeout(save, delay); else save();
  };
  const leave = () => {
    if (!typed.current) { save(); return; }
    const raw = now.current;
    const out = settle();
    const next = latest.current.tidy && raw !== '' ? latest.current.tidy(raw) : latest.current.format(out);
    now.current = next;
    setText(next);
  };
  return { text, change, leave };
};

type Shared = 'value' | 'onChange' | 'defaultValue';
type TextProps<T> = Partial<Pick<DraftOptions<T>, 'format' | 'parse' | 'same' | 'tidy' | 'delay'>> & { value: T; onChange: (next: T) => void };

const asText = (value: unknown): string => (value === undefined || value === null ? '' : String(value));
const useBox = <T,>({ value, onChange, format = asText, parse = (text: string) => text as unknown as T, same, tidy, delay }: TextProps<T>) =>
  useDraftText<T>({ value, onChange, format, parse, same, tidy, delay });

export type DraftInputProps<T> = TextProps<T> & Omit<React.InputHTMLAttributes<HTMLInputElement>, Shared>;
export const DraftInput = <T,>({ value, onChange, format, parse, same, tidy, delay, onBlur, ...rest }: DraftInputProps<T>) => {
  const box = useBox<T>({ value, onChange, format, parse, same, tidy, delay });
  return <input {...rest} value={box.text} onChange={(event) => box.change(event.target.value)} onBlur={(event) => { box.leave(); onBlur?.(event); }} />;
};

export type DraftTextareaProps<T> = TextProps<T> & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, Shared>;
export const DraftTextarea = <T,>({ value, onChange, format, parse, same, tidy, delay, onBlur, ...rest }: DraftTextareaProps<T>) => {
  const box = useBox<T>({ value, onChange, format, parse, same, tidy, delay });
  return <textarea {...rest} value={box.text} onChange={(event) => box.change(event.target.value)} onBlur={(event) => { box.leave(); onBlur?.(event); }} />;
};

export type NumberBoxProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, Shared | 'type' | 'min' | 'max'> & {
  value: number | undefined;
  /** Called with undefined only when `allowEmpty` is set and the box is emptied. */
  onChange: (next: number | undefined) => void;
  min?: number;
  max?: number;
  format?: (value: number) => string;
  allowEmpty?: boolean;
  /** The limits only hold a number back while it is typed; the owner of the value applies its own limits when the box is left. */
  keepOutside?: boolean;
};
/** A number box. A number inside the limits is saved as it is typed; the limits are applied when the box is left or Enter is pressed. */
export const NumberBox: React.FC<NumberBoxProps> = ({ value, onChange, min, max, format = String, allowEmpty, keepOutside, onBlur, onKeyDown, ...rest }) => {
  const read = (text: string): number | Held | undefined => {
    if (text.trim() === '') return allowEmpty ? undefined : HOLD;
    const number = Number(text);
    return Number.isFinite(number) ? number : HOLD;
  };
  const limit = (number: number): number => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, number));
  const box = useDraftText<number | undefined>({
    value,
    onChange,
    format: (entry) => (entry === undefined ? '' : format(entry)),
    parse: (text) => { const out = read(text); return typeof out === 'number' && out !== limit(out) ? HOLD : out; },
    finish: (text) => { const out = read(text); return typeof out === 'number' && !keepOutside ? limit(out) : out; },
    same: (text, other) => (other === undefined ? text.trim() === '' : text.trim() !== '' && Number(text) === other),
  });
  return <input {...rest} type="number" min={min} max={max} value={box.text} onChange={(event) => box.change(event.target.value)} onBlur={(event) => { box.leave(); onBlur?.(event); }} onKeyDown={(event) => { if (event.key === 'Enter') box.leave(); onKeyDown?.(event); }} />;
};

/**
 * A local copy of a saved object for a form whose store is slow. The form shows every key at once; the changed fields are saved after a short pause,
 * when `flush` is called and when the form goes away. Only the changed fields are sent, so what something else saved meanwhile is kept.
 */
export const useSavedDraft = <T extends object>(value: T, save: (patch: Partial<T>) => unknown, delay = 700) => {
  const [, redraw] = useState(0);
  const waiting = useRef<Partial<T>>({});
  const sent = useRef<Partial<T>>({});
  const saveRef = useRef(save);
  saveRef.current = save;
  const timer = useRef<ReturnType<typeof setTimeout>>();
  for (const key of Object.keys(waiting.current) as Array<keyof T>) {
    // The store has it now; from here on the saved value is shown again.
    if (JSON.stringify(value[key]) === JSON.stringify(waiting.current[key])) { delete waiting.current[key]; delete sent.current[key]; }
  }
  const shown = { ...value, ...waiting.current };
  const shownRef = useRef(shown);
  shownRef.current = shown;

  const flush = () => {
    clearTimeout(timer.current);
    const patch: Partial<T> = {};
    for (const key of Object.keys(waiting.current) as Array<keyof T>) if (sent.current[key] !== waiting.current[key]) patch[key] = waiting.current[key];
    if (!Object.keys(patch).length) return;
    Object.assign(sent.current, patch);
    void Promise.resolve(saveRef.current(patch)).then((result) => {
      // A save that failed stays on screen and is tried again with the next one.
      if (result === null) for (const key of Object.keys(patch) as Array<keyof T>) delete sent.current[key];
    });
  };
  const change = (next: T) => {
    const base = shownRef.current;
    for (const key of Object.keys(next) as Array<keyof T>) if (next[key] !== base[key]) waiting.current[key] = next[key];
    shownRef.current = { ...base, ...next };
    redraw((count) => count + 1);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
  };
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps
  return { draft: shown, change, flush };
};
