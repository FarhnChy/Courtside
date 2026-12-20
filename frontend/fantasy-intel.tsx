import { createRoot, type Root } from 'react-dom/client';

interface Summary {
  visible: number;
  total: number;
  out: number;
}

function IntelSummary({ visible, total, out }: Summary) {
  let tip = 'Check the latest injury report before your lineup locks.';
  if (!total) tip = 'No injuries reported. Check again before tipoff.';
  else if (!visible) tip = 'Clear the filters to see all reported players.';
  else if (out) tip = `${out} out. Check your bench for a replacement before tipoff.`;

  return <><strong>{visible} of {total} reported players</strong>{' '}<span>{tip}</span></>;
}

let root: Root | undefined;
export function renderIntel(container: HTMLElement, summary: Summary | null) {
  root ??= createRoot(container);
  root.render(summary && <IntelSummary {...summary} />);
}
