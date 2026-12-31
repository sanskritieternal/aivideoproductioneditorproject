import React, { useEffect, useState } from 'react';
import { getLocalOnly, isLocalOnlyAvailable, setLocalOnly } from '../services/localOnly';

/** The "local only" switch at the top of Settings > AI providers. */
const LocalOnlySwitch: React.FC = () => {
  const [on, setOn] = useState(false);
  useEffect(() => { if (isLocalOnlyAvailable()) void getLocalOnly().then(setOn); }, []);
  if (!isLocalOnlyAvailable()) return null;
  return (
    <div className="pk-card">
      <label className="pk-switch">
        <span>
          <span className="pk-card__title" style={{ display: 'block' }}>Local only</span>
          <span className="pk-hint">Nothing leaves this computer. Any step that would go online (assistant, text, pictures, video, voice, downloads, agents) stops and says why. Models and servers on this computer keep working.</span>
        </span>
        <input type="checkbox" data-testid="local-only" checked={on} onChange={(event) => { void setLocalOnly(event.target.checked).then(setOn); }} />
      </label>
    </div>
  );
};

export default LocalOnlySwitch;
