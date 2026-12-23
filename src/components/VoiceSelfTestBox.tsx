// "Test the voices" box of the Voice page: each engine that is set up speaks one short line and what comes back is measured (how long it
// took, how long the audio is, where the speech is, how loud, whether it is clipped, whether the voice gave word times, and, if asked,
// what a transcription hears). It is the answer to "does this engine really work here?" without listening to anything. The rules and
// the measurements are in services/voiceSelfTest.ts.
import { formatDayTime } from '../utils/formatDay';
import React, { useMemo, useState } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import { currentEngineEnv, testNow } from '../services/voiceSelfTestRun';
import { describeAccount, fetchAccount } from '../services/elevenLabsAccount';
import {
  TEST_LANGUAGES, describeResult, formatReport, probeEngines, type EngineTestResult, type PageVoice, type TestEngineId,
} from '../services/voiceSelfTest';

type Props = {
  /** The engine and voice the Voice page has chosen now: ElevenLabs is tried with its voice, the others with theirs when they are the page's. */
  page: PageVoice;
};

const VERDICT_STYLE: Record<EngineTestResult['verdict'], string> = {
  working: 'bg-success/15 text-success',
  check: 'bg-warn/15 text-warn',
  failed: 'bg-danger/15 text-danger',
  skipped: 'bg-fg/10 text-fg-muted',
};
const VERDICT_LABEL: Record<EngineTestResult['verdict'], string> = { working: 'Working', check: 'To check', failed: 'Failed', skipped: 'Not tried' };

const VoiceSelfTestBox: React.FC<Props> = ({ page }) => {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<string>('en');
  const [hearBack, setHearBack] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<Partial<Record<TestEngineId, EngineTestResult>>>({});
  // What ElevenLabs says about the account (plan, characters left, voice slots): asked on request, free, and shown as it came.
  const [account, setAccount] = useState<{ ok: boolean; text: string } | null>(null);
  const [asking, setAsking] = useState(false);
  // The probes are read again whenever the box is drawn, so a key added in Settings shows up without reloading.
  const probes = useMemo(() => (open ? probeEngines(currentEngineEnv()) : []), [open, busy]);
  const done = Object.values(results) as EngineTestResult[];
  const summary = done.length
    ? `${done.filter((result) => result.verdict === 'working').length} working${done.some((result) => result.verdict === 'check') ? `, ${done.filter((result) => result.verdict === 'check').length} to check` : ''}${done.some((result) => result.verdict === 'failed') ? `, ${done.filter((result) => result.verdict === 'failed').length} failed` : ''}`
    : 'not run';

  const run = async (engines: TestEngineId[]) => {
    if (!engines.length || busy) return;
    const spending = probes.filter((probe) => engines.includes(probe.engine) && probe.ready && probe.paid);
    const names = spending.map((probe) => probe.label);
    if (spending.length || hearBack) {
      const parts = [
        spending.length ? `One short line is spoken with ${names.join(', ')}, which uses provider credits.` : '',
        hearBack ? 'Each clip is then played back to the transcription chosen in Settings, which can use credits too.' : '',
      ].filter(Boolean);
      if (!(await confirmAction(parts.join(' '), { title: 'Test the voices?', confirmLabel: 'Test' }))) return;
    }
    setBusy('Starting…');
    try {
      const found = await testNow(engines, page, language, {
        hearBack,
        onProgress: (index, total, engine) => setBusy(`Testing ${index + 1} of ${total}: ${probes.find((probe) => probe.engine === engine)?.label ?? engine}…`),
      });
      setResults((previous) => ({ ...previous, ...Object.fromEntries(found.map((result) => [result.engine, result])) }));
    } finally {
      setBusy(null);
    }
  };

  const checkAccount = async () => {
    if (asking) return;
    setAsking(true);
    try {
      setAccount({ ok: true, text: describeAccount(await fetchAccount()) });
    } catch (error) {
      setAccount({ ok: false, text: error instanceof Error ? error.message : String(error) });
    } finally {
      setAsking(false);
    }
  };

  const copyReport = async () => {
    const list = probes.map((probe) => results[probe.engine]).filter((entry): entry is EngineTestResult => Boolean(entry));
    if (!list.length) { notify('Run the test first.', { tone: 'info' }); return; }
    const text = formatReport(list, { language, hearBack, when: formatDayTime(Date.now()) });
    try {
      await navigator.clipboard.writeText(text);
      notify('The report is copied. Paste it where you need it.', { tone: 'success' });
    } catch {
      // Without clipboard permission, a hidden text box and the old copy command still work.
      const box = document.createElement('textarea');
      box.value = text;
      box.style.position = 'fixed';
      box.style.opacity = '0';
      document.body.appendChild(box);
      box.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch { copied = false; }
      document.body.removeChild(box);
      notify(copied ? 'The report is copied. Paste it where you need it.' : 'The report could not be copied here.', { tone: copied ? 'success' : 'warning' });
    }
  };

  const ready = probes.filter((probe) => probe.ready);
  return (
    <div className="rounded-lg border border-fg/10 p-2" data-testid="voice-self-test">
      <button type="button" className="flex min-h-[22px] w-full items-center justify-between text-left text-xs" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span><strong>Test the voices:</strong> {summary}</span>
        <span className="text-fg-subtle">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-2">
          <p className="text-[11px] text-fg-subtle">Each engine that is set up speaks one short line, and what comes back is measured: how long it took, how long the audio is, where the speech starts, how loud it is, whether it is clipped. It tells you whether an engine works here; it cannot tell you whether it sounds good.</p>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <label className="flex items-center gap-1">Language
              <select className="app-select app-select--compact text-[11px]" value={language} onChange={(event) => setLanguage(event.target.value)} aria-label="Language of the test line" data-testid="self-test-language">
                {TEST_LANGUAGES.map((entry) => <option key={entry.code} value={entry.code}>{entry.name}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-1" title="The clip is sent to the transcription chosen in Settings and what it hears is compared with the line. One more request for each engine.">
              <input type="checkbox" checked={hearBack} onChange={(event) => setHearBack(event.target.checked)} aria-label="Play each clip back to a transcription" data-testid="self-test-hear" />
              Play each clip back to a transcription
            </label>
            <button type="button" className="app-button app-secondary text-[11px]" disabled={Boolean(busy) || !ready.length} onClick={() => void run(ready.map((probe) => probe.engine))} data-testid="self-test-all">Test all that are ready ({ready.length})</button>
            <button type="button" className="app-button text-[11px]" disabled={!done.length} onClick={() => void copyReport()} data-testid="self-test-copy">Copy report</button>
            {busy && <span className="text-accent" role="status">{busy}</span>}
          </div>
          <ul className="flex flex-col gap-1" aria-label="Engines">
            {probes.map((probe) => {
              const result = results[probe.engine];
              return (
                <li key={probe.engine} className="flex flex-col gap-0.5 rounded-md border border-fg/10 p-1.5 text-xs" data-testid="self-test-engine" data-engine={probe.engine}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 font-medium">{probe.label}{probe.paid ? <span className="ml-1 text-[10px] font-normal text-fg-subtle">uses credits</span> : null}</span>
                    {result && <span className={`rounded px-1.5 py-0.5 text-[10px] ${VERDICT_STYLE[result.verdict]}`} data-testid="self-test-verdict">{VERDICT_LABEL[result.verdict]}</span>}
                    <button type="button" className="app-button text-[11px]" disabled={Boolean(busy) || !probe.ready} title={probe.ready ? 'Speak one short line with this engine and measure it' : probe.why} onClick={() => void run([probe.engine])} data-testid="self-test-run">Test</button>
                  </div>
                  {!probe.ready && <div className="text-[10px] text-fg-subtle">Not set up: {probe.why}</div>}
                  {probe.engine === 'elevenlabs' && probe.ready && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <button type="button" className="app-button text-[11px]" disabled={asking} title="Ask ElevenLabs about your plan: characters left, voice slots, whether it makes a voice from samples. Free: it uses no credits." onClick={() => void checkAccount()} data-testid="self-test-account">{asking ? 'Asking…' : 'Check the account (free)'}</button>
                      {account && <span className={account.ok ? 'text-fg-muted' : 'text-danger'} role="status" data-testid="self-test-account-result">{account.text}</span>}
                    </div>
                  )}
                  {result && (
                    <div className="text-[11px] text-fg-muted" data-testid="self-test-result">
                      {describeResult(result)}
                      {result.audioSeconds !== undefined && <div className="text-[10px] text-fg-subtle">{result.voice || 'default voice'} · {result.audioSeconds} s{result.sampleRate ? ` at ${result.sampleRate} Hz` : ''} · speech {result.speechStart ?? '-'} to {result.speechEnd ?? '-'} s · voice level {result.levelDb} dB · {result.wordTimes ? 'word times from the voice' : 'no word times from the voice'}</div>}
                      {result.heard && <div className="text-[10px] text-fg-subtle">Heard: {result.heard.text}</div>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};

export default VoiceSelfTestBox;
