import React, { useState } from 'react';
import { CANDIDATE_AGENTS, agentCheckSteps, isSafeCommandName, type AgentRegistryEntry } from '../services/agentRegistry';
import { isLocalAgentsAvailable, probeLocalAgentCommand } from '../services/localAgentsService';

/**
 * Other command-line agents the owner may add (plan 107, stage 5b). Each is checked one at a time. Step 1 (is the command on this
 * computer) runs here; the other steps need the tool's own flags and are added together with the tool, so a candidate is never offered for
 * a job before then and a step not run is never shown as passed.
 */
export const AgentCandidates: React.FC = () => {
  const [commands, setCommands] = useState<Record<string, string>>({});
  const [found, setFound] = useState<Record<string, { found: boolean | null; path?: string | null; error?: string }>>({});
  const [busy, setBusy] = useState('');
  const commandOf = (entry: AgentRegistryEntry) => commands[entry.id] ?? entry.command;
  const check = async (entry: AgentRegistryEntry) => {
    const command = commandOf(entry).trim();
    if (!isSafeCommandName(command)) { setFound((current) => ({ ...current, [entry.id]: { found: null, error: 'Use a plain command name: letters, digits, dot, dash or underscore.' } })); return; }
    setBusy(entry.id);
    try { const result = await probeLocalAgentCommand(command); setFound((current) => ({ ...current, [entry.id]: result })); } finally { setBusy(''); }
  };
  return (
    <details className="settings-candidates" data-testid="agent-candidates">
      <summary>Other agents you can add <small>{CANDIDATE_AGENTS.length} candidates, none confirmed</small></summary>
      <p className="pk-hint">These tools may or may not work with the Studio. A candidate is offered for no job until its check passes, one tool at a time, with your own sign-in. Kimi, Qwen, DeepSeek, GLM, Grok and Mistral stay available by API key under AI providers whatever happens here.</p>
      {!isLocalAgentsAvailable() && <div className="pk-alert pk-alert--info">Checking a tool works in the desktop app only.</div>}
      {CANDIDATE_AGENTS.map((entry) => {
        const result = found[entry.id];
        const steps = agentCheckSteps(result ? result.found : null);
        return (
          <div key={entry.id} className="settings-provider" data-agent={entry.id}>
            <div className="settings-provider__head">
              <div className="settings-provider__name"><strong>{entry.label}</strong><span className="pk-chip">candidate</span></div>
              <span className="pk-actions">
                <input aria-label={`Command name for ${entry.label}`} className="app-input" style={{ width: '9rem' }} value={commandOf(entry)} onChange={(event) => setCommands((current) => ({ ...current, [entry.id]: event.target.value }))} />
                <button type="button" className="edit-text-btn edit-text-btn--outline" disabled={busy === entry.id || !isLocalAgentsAvailable()} onClick={() => { void check(entry); }}>{busy === entry.id ? 'Checking…' : 'Check it'}</button>
              </span>
            </div>
            {result && (
              <ol className="pk-hint" aria-label={`Check of ${entry.label}`}>
                {steps.map((step) => <li key={step.id}>{step.label}: <strong>{step.state === 'pass' ? 'pass' : step.state === 'fail' ? 'not found' : 'not run yet'}</strong></li>)}
              </ol>
            )}
            {result?.found && <p className="pk-hint">Found at {result.path}. The other steps are added together with this tool; it is not offered for any job yet.</p>}
            {result?.error && <p className="pk-hint">{result.error}</p>}
            {entry.acp && <p className="pk-hint" data-testid="agent-candidate-notes">{result?.found ? '' : `Install: ${entry.acp.install}. `}Sign in: {entry.loginHint} Starts as an agent with: {[entry.command, ...entry.acp.args].join(' ')} (from its own docs, not yet run here).</p>}
          </div>
        );
      })}
    </details>
  );
};

export default AgentCandidates;
