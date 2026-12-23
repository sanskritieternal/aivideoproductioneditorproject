/** GLB models of this project. Only files from this computer, and only files with everything inside. */
import React, { useState } from 'react';
import { MAX_MODEL_BYTES, MAX_MODELS } from '../glbModel.ts';
import type { ChoreographyModel, ChoreographyScore } from '../types.ts';
import { Note, Panel } from './parts.tsx';
import type { Choreography } from './useChoreography.ts';

export const ModelsPanel: React.FC<{ models: ChoreographyModel[]; score: ChoreographyScore; desk: Choreography; loadError: string }> = ({ models, score, desk, loadError }) => {
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState('');
  const missing = [...new Set(score.entities.map((entity) => entity.model).filter((id): id is string => Boolean(id) && !models.some((model) => model.id === id)))];
  const uses = (id: string) => score.entities.filter((entity) => entity.model === id).length;
  const place = (model: ChoreographyModel) => {
    const taken = new Set(score.entities.map((entity) => entity.id));
    let id = model.id;
    for (let i = 2; taken.has(id); i += 1) id = `${model.id}_${i}`;
    desk.setText(`entity ${id} 0 0 0 ${model.fileName.replace(/\.glb$/i, '').replace(/[=\s]+/g, ' ').trim() || id} kind=prop model=${model.id}\n${desk.latest.current.state.scoreText}`);
  };
  return (
    <Panel title="3D models" hint={`Use a GLB file from your computer instead of a simple shape. Up to ${MAX_MODELS} models, each up to ${MAX_MODEL_BYTES / 1024 / 1024} MB. They are kept in this project.`}>
      <label className="flex flex-wrap items-center gap-2 text-xs">Add a GLB file
        <input type="file" accept=".glb,model/gltf-binary" onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          setError('');
          if (file.size > MAX_MODEL_BYTES) { setError(`This model is too big. The limit is ${MAX_MODEL_BYTES / 1024 / 1024} MB.`); return; }
          desk.addModelFile(file).catch((failure) => setError(failure instanceof Error ? failure.message : String(failure)));
        }} />
      </label>
      {error || loadError ? <Note bad>{error || loadError}</Note> : null}
      {missing.length ? <Note bad>{`The score uses a model that is not here: ${missing.join(', ')}. A simple shape is shown.`}</Note> : null}
      {models.length ? (
        <ul className="flex flex-col gap-2">
          {models.map((model) => (
            <li key={model.id} className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium">{model.fileName}</span>
              <span className="text-fg-muted">{`${(model.bytes / 1024 / 1024).toFixed(1)} MB, in the score: model=${model.id}`}</span>
              <button type="button" className="app-button" onClick={() => place(model)}>Put on the stage</button>
              {removing === model.id ? (
                <>
                  <button type="button" className="app-button app-danger" onClick={() => { desk.removeModel(model.id); setRemoving(''); }}>{uses(model.id) ? `Delete (used ${uses(model.id)} times)` : 'Yes, delete'}</button>
                  <button type="button" className="app-button" onClick={() => setRemoving('')}>Keep</button>
                </>
              ) : <button type="button" className="app-button" onClick={() => setRemoving(model.id)}>Delete</button>}
            </li>
          ))}
        </ul>
      ) : null}
      <Note>Add size=1.8 for the height in metres and turn=90 to turn it.</Note>
    </Panel>
  );
};
