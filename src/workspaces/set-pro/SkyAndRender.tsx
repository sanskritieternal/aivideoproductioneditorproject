/**
 * World properties for the sun, the sky, the render look and the environment maps: the tools
 * the Classic tab had (plan 110). Every field runs a command, so it is saved and undoable.
 */
import React, { useRef } from 'react';
import type { SetDesignState } from '../../types';
import { setDesignBus } from '../../setdesign/bus.ts';
import { findSunLight, sunFromLight } from '../../scene/sharedSun.ts';
import { normalizeStage } from '../../scene/stageModel.ts';
import { BUILTIN_ASSET_PACKS, POLYHAVEN_STARTER_HDRI_PACK_ID, buildAssetPackManifest, getAssetPackItemsByType, getDefaultHdriAssets, getDownloadableAssetPacks } from '../../data/assetPacks.ts';
import { HDRI_IMPORT_ACCEPT, isSupportedHdriFile } from '../../utils/setDesignRender.ts';
import { fileUrlOf } from '../../utils/fileUrl.ts';
import { NumberField, Panel, Prop, runCommand } from './ui.tsx';

const edit = (label: string) => ({
  onBegin: () => { if (!setDesignBus.inInteraction()) setDesignBus.beginInteraction(label); },
  onEnd: (commit: boolean) => setDesignBus.endInteraction(commit),
});

type Props = { scene: SetDesignState; onError: (message: string) => void };

const RENDER_PRESETS = getAssetPackItemsByType(BUILTIN_ASSET_PACKS, 'render-preset').filter((item) => item.renderPreset);
const HDRIS = getDefaultHdriAssets();
const STARTER_PACK = BUILTIN_ASSET_PACKS.find((pack) => pack.id === POLYHAVEN_STARTER_HDRI_PACK_ID) || BUILTIN_ASSET_PACKS[0];

export const SunSection: React.FC<Props> = ({ scene, onError }) => {
  const light = findSunLight(scene.lights);
  const north = normalizeStage(scene.stage).plan?.sun?.northDeg || 0;
  const sun = sunFromLight(light, north);
  const on = !!light && !light.hidden;
  const set = (args: Record<string, unknown>) => runCommand('scene.sun', args, onError);
  return (
    <Panel title="Sun" automationId="setdesign-props-sun">
      <label className="sdx-check"><input type="checkbox" checked={on} onChange={(event) => set({ on: event.target.checked })} data-automation-id="setdesign-sun-on" /> Sun light</label>
      <Prop label="Azimuth"><NumberField value={sun?.azimuthDeg ?? 180} unit="°" digits={0} step={5} min={0} max={360} {...edit('Sun')} onChange={(v) => set({ azimuth: v })} automationId="setdesign-sun-azimuth" /></Prop>
      <Prop label="Elevation"><NumberField value={sun?.elevationDeg ?? 30} unit="°" digits={0} step={5} min={-5} max={90} {...edit('Sun')} onChange={(v) => set({ elevation: v })} automationId="setdesign-sun-elevation" /></Prop>
      <Prop label="Sun power"><NumberField value={light?.power ?? light?.intensity ?? 1.6} digits={1} step={0.1} min={0} max={20} {...edit('Sun')} onChange={(v) => set({ power: v })} automationId="setdesign-sun-power" /></Prop>
      <div className="sdx-note">This is the set's own sun light, the same one Scene Map shows. It shines in "Rendered", Clay and Depth.</div>
    </Panel>
  );
};

export const RenderSection: React.FC<Props> = ({ scene, onError }) => {
  const world = scene.world || { color: '#3d3d40', strength: 0.6 };
  return (
    <Panel title="Sky and render" automationId="setdesign-props-render">
      <label className="sdx-check"><input type="checkbox" checked={!!world.sky} onChange={(event) => runCommand('scene.render', { sky: event.target.checked }, onError)} data-automation-id="setdesign-sky" /> Procedural sky</label>
      <Prop label="Quality">
        <select aria-label="Quality" className="sdx-select" style={{ width: '100%' }} value={world.quality || 'standard'} onChange={(event) => runCommand('scene.render', { quality: event.target.value }, onError)} data-automation-id="setdesign-quality">
          <option value="standard">Standard</option>
          <option value="realtime">Realtime</option>
          <option value="cinematic">Cinematic Preview</option>
          <option value="final">Final Still</option>
        </select>
      </Prop>
      <Prop label="Exposure"><NumberField value={world.exposure ?? 1} digits={2} step={0.05} min={0.1} max={3} slider {...edit('Exposure')} onChange={(v) => runCommand('scene.render', { exposure: v }, onError)} automationId="setdesign-exposure" /></Prop>
      <div className="sdx-note">Sky, quality and exposure show in "Rendered" and in reference frames taken in that mode.</div>
      {RENDER_PRESETS.map((item) => (
        <button key={item.id} type="button" className="sdx-btn" onClick={() => runCommand('scene.render_preset', { preset: item.id }, onError)} data-automation-id={`setdesign-render-preset-${item.id}`}>{item.label}</button>
      ))}
    </Panel>
  );
};

const download = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export const HdriSection: React.FC<Props> = ({ scene, onError }) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const world = scene.world;
  const page = getDownloadableAssetPacks()[0];

  const importFile = (file: File) => {
    if (!isSupportedHdriFile(file.name)) { onError('Import a .hdr or .exr environment file.'); return; }
    const path = window.electron?.analysisTools?.pathForFile(file);
    if (!path) { onError('This file cannot be read from disk. In the browser, paste a .hdr or .exr address instead.'); return; }
    runCommand('scene.hdri', { url: fileUrlOf(path) }, onError);
  };

  return (
    <Panel title="Environment maps (HDRI)" automationId="setdesign-props-hdri">
      <input ref={fileRef} type="file" accept={HDRI_IMPORT_ACCEPT} hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) importFile(file); event.currentTarget.value = ''; }} />
      <div style={{ display: 'flex', gap: 4 }}>
        <button type="button" className="sdx-btn" style={{ flex: 1 }} onClick={() => fileRef.current?.click()} data-automation-id="setdesign-hdri-import">Import HDRI</button>
        <button type="button" className="sdx-btn" style={{ flex: 1 }} disabled={!world?.hdriUrl} onClick={() => runCommand('scene.hdri', { clear: true }, onError)} data-automation-id="setdesign-hdri-clear">Clear HDRI</button>
      </div>
      <div className="sdx-note">{STARTER_PACK?.label || 'Starter HDRIs'} · {STARTER_PACK?.license || 'CC0'}</div>
      {HDRIS.map((item) => (
        <div key={item.id}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {item.previewUrl && <img src={item.previewUrl} alt="" loading="lazy" style={{ width: 28, height: 28, objectFit: 'cover' }} />}
            <span>{item.label}</span>
          </div>
          <div style={{ display: 'flex', gap: 4, marginTop: 2 }}>
            <button type="button" className="sdx-btn" style={{ flex: 1 }} onClick={() => runCommand('scene.hdri', { url: item.url || item.downloadUrl }, onError)} data-automation-id={`setdesign-hdri-use-${item.id}`}>Use</button>
            <a className="sdx-btn" href={item.downloadUrl || item.url} download>HDR</a>
            <a className="sdx-btn" href={item.sourcePageUrl} target="_blank" rel="noreferrer">Page</a>
          </div>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 4 }}>
        {page && <button type="button" className="sdx-btn" style={{ flex: 1 }} onClick={() => window.open(page.downloadUrl || page.sourceUrl, '_blank', 'noopener,noreferrer')}>Open Poly Haven</button>}
        {STARTER_PACK && <button type="button" className="sdx-btn" style={{ flex: 1 }} onClick={() => download(`${STARTER_PACK.id}.json`, JSON.stringify(buildAssetPackManifest(STARTER_PACK), null, 2))}>Pack Manifest</button>}
      </div>
    </Panel>
  );
};
