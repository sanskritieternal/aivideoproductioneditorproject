/**
 * A very small stand-in for React, for tests that type into a real component one key at a time (the repository has no DOM test library).
 * It runs function components with their hooks and keeps them mounted by place and key. It draws no DOM: `find` gives the host element's props.
 */
export const Fragment = Symbol.for('mini.fragment');
let current = null;
let slot = 0;

export const createElement = (type, props, ...children) => {
  const { key = null, ...rest } = props ?? {};
  if (children.length) rest.children = children.length === 1 ? children[0] : children;
  return { type, key, props: rest };
};
export const jsx = (type, props, key) => ({ type, key: key ?? props?.key ?? null, props: props ?? {} });
export const jsxs = jsx;
export const jsxDEV = jsx;

const changed = (a, b) => !a || !b || a.length !== b.length || a.some((value, at) => !Object.is(value, b[at]));
const hook = (make) => { const at = slot; slot += 1; if (!(at in current.hooks)) current.hooks[at] = make(); return current.hooks[at]; };

export const useState = (first) => {
  const own = current;
  const cell = hook(() => {
    const made = { value: typeof first === 'function' ? first() : first };
    made.set = (next) => {
      const value = typeof next === 'function' ? next(made.value) : next;
      if (Object.is(value, made.value)) return;
      made.value = value;
      own.root.dirty = true;
    };
    return made;
  });
  return [cell.value, cell.set];
};
export const useReducer = (reducer, first) => { const [state, set] = useState(first); return [state, (action) => set((now) => reducer(now, action))]; };
export const useRef = (first) => hook(() => ({ current: first }));
export const useMemo = (make, deps) => {
  const cell = hook(() => ({}));
  if (changed(cell.deps, deps)) { cell.value = make(); cell.deps = deps; }
  return cell.value;
};
export const useCallback = (fn, deps) => useMemo(() => fn, deps);
export const useEffect = (fn, deps) => {
  const cell = hook(() => ({ effect: true }));
  if (deps === undefined || changed(cell.deps, deps)) { cell.deps = deps; cell.next = fn; current.root.effects.push(cell); }
};
export const useLayoutEffect = useEffect;
export const useId = () => hook(() => `id-${Math.random().toString(36).slice(2)}`);
export const useSyncExternalStore = (subscribe, read) => read();
export const createContext = (value) => { const context = { value }; context.Provider = ({ children }) => children; return context; };
export const useContext = (context) => context.value;
export const memo = (component) => component;
export const forwardRef = (render) => (props) => render(props, props.ref);
export const lazy = () => () => null;
export const Suspense = ({ children }) => children;
export const createPortal = (children) => children;

export default { createElement, Fragment, useState, useReducer, useRef, useMemo, useCallback, useEffect, useLayoutEffect, useId, useSyncExternalStore, createContext, useContext, memo, forwardRef, lazy, Suspense };

const release = (instance) => { for (const cell of Object.values(instance.hooks)) if (cell?.effect && typeof cell.cleanup === 'function') cell.cleanup(); };

export const mount = (element) => {
  const root = { dirty: false, effects: [], instances: new Map(), tree: [] };
  let top = element;
  const draw = () => {
    const seen = new Map();
    const walk = (node, path) => {
      if (node === null || node === undefined || typeof node === 'boolean') return [];
      if (Array.isArray(node)) return node.flatMap((child, at) => walk(child, `${path}/${child?.key ?? at}`));
      if (typeof node !== 'object') return [String(node)];
      if (node.type === Fragment) return walk(node.props.children, `${path}/f`);
      if (typeof node.type === 'function') {
        const id = `${path}<${node.type.name}:${node.key ?? ''}>`;
        let instance = root.instances.get(id);
        if (!instance || instance.type !== node.type) instance = { type: node.type, hooks: {}, root };
        seen.set(id, instance);
        const [before, beforeSlot] = [current, slot];
        current = instance; slot = 0;
        const out = node.type(node.props);
        current = before; slot = beforeSlot;
        return walk(out, id);
      }
      return [{ tag: node.type, props: node.props, children: walk(node.props.children, `${path}/${node.type}`) }];
    };
    const tree = walk(top, '');
    const gone = [...root.instances].filter(([id, instance]) => seen.get(id) !== instance);
    root.instances = seen;
    root.tree = tree;
    for (const [, instance] of gone) release(instance);
    for (const cell of root.effects.splice(0)) {
      if (typeof cell.cleanup === 'function') cell.cleanup();
      cell.cleanup = cell.next();
    }
  };
  const settle = () => { let turns = 0; do { root.dirty = false; draw(); turns += 1; } while (root.dirty && turns < 50); };
  settle();

  const all = (match, nodes = root.tree) => nodes.flatMap((node) => (typeof node === 'string' ? [] : [...(match(node) ? [node] : []), ...all(match, node.children)]));
  const find = (match) => {
    const test = typeof match === 'string' ? (node) => node.props['aria-label'] === match || node.props.id === match : match;
    const found = all(test)[0];
    if (!found) throw new Error(`Not on the page: ${String(match)}`);
    return found;
  };
  const act = (work) => { const out = work(); settle(); return out; };
  const value = (match) => find(match).props.value;
  /** Puts `text` into the box one key at a time, at the end or at `at`, the way a controlled box works: the next key starts from what is shown. */
  const type = (match, text, at) => {
    let place = at;
    for (const key of text) {
      const now = String(value(match));
      const next = place === undefined ? now + key : now.slice(0, place) + key + now.slice(place);
      if (place !== undefined) place += 1;
      act(() => find(match).props.onChange({ target: { value: next } }));
    }
  };
  const clear = (match) => act(() => find(match).props.onChange({ target: { value: '' } }));
  const blur = (match) => act(() => find(match).props.onBlur?.({}));
  return {
    find, all, act, value, type, clear, blur,
    render: (next) => { top = next; settle(); },
    redraw: settle,
    unmount: () => { top = null; settle(); },
  };
};
