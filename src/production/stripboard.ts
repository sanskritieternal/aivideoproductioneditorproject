/**
 * Production Breakdown, Stripboard & Call-Sheet Helpers (PKG-24c).
 *
 * Pure TypeScript scheduling utilities that group scenes into shooting strips
 * by location and lighting time (INT/EXT + DAY/NIGHT) and summarize cast calls
 * without requiring any external database or API keys.
 */

export type SceneTime = 'DAY' | 'NIGHT' | 'DAWN' | 'DUSK';
export type SceneSetting = 'INT' | 'EXT';

export type BreakdownScene = {
  sceneNumber: number;
  title: string;
  setting: SceneSetting;
  time: SceneTime;
  location: string;
  characters: readonly string[];
  estimatedMinutes: number;
  props?: readonly string[];
};

export type StripboardGroup = {
  key: string;
  location: string;
  setting: SceneSetting;
  time: SceneTime;
  sceneNumbers: number[];
  totalMinutes: number;
  cast: string[];
  props: string[];
};

export type CallSheetSummary = {
  totalScenes: number;
  totalMinutes: number;
  uniqueLocations: string[];
  castCalls: Array<{ character: string; scenes: number[]; totalMinutes: number }>;
  groups: StripboardGroup[];
};

const TIME_ORDER: Record<SceneTime, number> = { DAWN: 0, DAY: 1, DUSK: 2, NIGHT: 3 };

export const buildStripboard = (scenes: readonly BreakdownScene[]): StripboardGroup[] => {
  const map = new Map<string, {
    location: string;
    setting: SceneSetting;
    time: SceneTime;
    sceneNumbers: number[];
    totalMinutes: number;
    cast: Set<string>;
    props: Set<string>;
  }>();

  for (const scene of scenes) {
    const location = scene.location.trim() || 'Unspecified location';
    const key = `${location.toLowerCase()}|${scene.setting}|${scene.time}`;
    let group = map.get(key);
    if (!group) {
      group = {
        location,
        setting: scene.setting,
        time: scene.time,
        sceneNumbers: [],
        totalMinutes: 0,
        cast: new Set(),
        props: new Set(),
      };
      map.set(key, group);
    }
    group.sceneNumbers.push(scene.sceneNumber);
    group.totalMinutes += Math.max(0, Number.isFinite(scene.estimatedMinutes) ? scene.estimatedMinutes : 0);
    for (const c of scene.characters) {
      const name = c.trim();
      if (name) group.cast.add(name);
    }
    for (const p of scene.props ?? []) {
      const name = p.trim();
      if (name) group.props.add(name);
    }
  }

  return [...map.entries()]
    .map(([key, g]) => ({
      key,
      location: g.location,
      setting: g.setting,
      time: g.time,
      sceneNumbers: [...g.sceneNumbers].sort((a, b) => a - b),
      totalMinutes: g.totalMinutes,
      cast: [...g.cast].sort((a, b) => a.localeCompare(b)),
      props: [...g.props].sort((a, b) => a.localeCompare(b)),
    }))
    .sort((a, b) => a.location.localeCompare(b.location) || TIME_ORDER[a.time] - TIME_ORDER[b.time]);
};

export const buildCallSheetSummary = (scenes: readonly BreakdownScene[]): CallSheetSummary => {
  const groups = buildStripboard(scenes);
  const castMap = new Map<string, { scenes: Set<number>; totalMinutes: number }>();
  const locations = new Set<string>();
  let totalMinutes = 0;

  for (const scene of scenes) {
    const mins = Math.max(0, Number.isFinite(scene.estimatedMinutes) ? scene.estimatedMinutes : 0);
    totalMinutes += mins;
    locations.add(scene.location.trim() || 'Unspecified location');
    for (const raw of scene.characters) {
      const name = raw.trim();
      if (!name) continue;
      let entry = castMap.get(name);
      if (!entry) {
        entry = { scenes: new Set(), totalMinutes: 0 };
        castMap.set(name, entry);
      }
      entry.scenes.add(scene.sceneNumber);
      entry.totalMinutes += mins;
    }
  }

  const castCalls = [...castMap.entries()]
    .map(([character, info]) => ({
      character,
      scenes: [...info.scenes].sort((a, b) => a - b),
      totalMinutes: info.totalMinutes,
    }))
    .sort((a, b) => b.totalMinutes - a.totalMinutes || a.character.localeCompare(b.character));

  return {
    totalScenes: scenes.length,
    totalMinutes,
    uniqueLocations: [...locations].sort((a, b) => a.localeCompare(b)),
    castCalls,
    groups,
  };
};
