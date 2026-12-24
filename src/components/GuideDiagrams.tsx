import React from 'react';

const BOX = { fill: 'rgb(var(--app-panel-rgb) / 0.9)', stroke: 'var(--shell-hairline)', strokeWidth: 1.2 } as const;
const ACCENT = { fill: 'rgb(var(--app-accent-rgb) / 0.12)', stroke: 'rgb(var(--app-accent-rgb) / 0.5)', strokeWidth: 1.2 } as const;

const Step: React.FC<{ x: number; y: number; w: number; title: string; lines: string[]; accent?: boolean }> = ({ x, y, w, title, lines, accent }) => (
  <g>
    <rect x={x} y={y} width={w} height={86} rx={10} {...(accent ? ACCENT : BOX)} />
    <text x={x + w / 2} y={y + 24} textAnchor="middle" fontSize="13" fontWeight="650" fill="currentColor">{title}</text>
    {lines.map((line, i) => <text key={i} x={x + w / 2} y={y + 44 + i * 15} textAnchor="middle" fontSize="11" fill="currentColor" opacity="0.72">{line}</text>)}
  </g>
);

const Arrow: React.FC<{ x1: number; x2: number; y: number }> = ({ x1, x2, y }) => (
  <g stroke="currentColor" opacity="0.5" strokeWidth="1.4" fill="none">
    <line x1={x1} y1={y} x2={x2 - 6} y2={y} />
    <path d={`M${x2 - 9} ${y - 4} L${x2 - 2} ${y} L${x2 - 9} ${y + 4}`} />
  </g>
);

/** What happens between picking a package folder and a changed project. Matches PackageImportButton and projectPackage.ts. */
export const ImportFlowDiagram: React.FC = () => (
  <figure className="guide-figure">
    <svg viewBox="0 0 760 260" role="img" aria-label="How an import works: pick a folder, the app reads it, you see a preview, you confirm, the project is updated and pictures are kept." style={{ width: '100%', height: 'auto' }}>
      <Step x={10} y={20} w={160} title="1. Pick a folder" lines={['Script → Import →', 'Script package folder…']} />
      <Arrow x1={170} x2={200} y={63} />
      <Step x={200} y={20} w={160} title="2. The app reads it" lines={['Each file is told apart', 'by name, then heading']} />
      <Arrow x1={360} x2={390} y={63} />
      <Step x={390} y={20} w={170} title="3. Preview" lines={['Counts, what is replaced,', 'and notes to fix']} accent />
      <Arrow x1={560} x2={590} y={63} />
      <Step x={590} y={20} w={160} title="4. You decide" lines={['Cancel: nothing changes', 'Import: go to 5']} />
      <path d="M670 106 L670 140 L400 140 L400 150" fill="none" stroke="currentColor" opacity="0.5" strokeWidth="1.4" />
      <Step x={300} y={150} w={200} title="5. The project is updated" lines={['Shots by number, references', 'by code, chapters by name']} accent />
      <Arrow x1={500} x2={535} y={193} />
      <Step x={540} y={150} w={210} title="Kept" lines={['Pictures and clips made', 'Old script (as a revision)']} />
      <text x={10} y={200} fontSize="11" fill="currentColor" opacity="0.72">Nothing is generated</text>
      <text x={10} y={215} fontSize="11" fill="currentColor" opacity="0.72">and no credits are spent.</text>
    </svg>
    <figcaption className="guide-note">The import never makes pictures or clips; it only fills in the project.</figcaption>
  </figure>
);

export const GUIDE_DIAGRAMS: Record<string, React.FC> = {
  'import-flow': ImportFlowDiagram,
};
