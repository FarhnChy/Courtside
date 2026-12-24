import { createRoot } from 'react-dom/client';

interface Side {
  code: string;
  form: string[];
  averages: (string | null)[];
  scorer: string;
}
interface History {
  series: {
    title: string;
    summary: string;
    meetings: { id?: string; date: string; teams: { code: string; score: string }[] }[];
  }[];
  teams: Side[];
}

function Form({ side }: { side: Side }) {
  return <span className="form-strip">{side.form.map((result, i) =>
    <b key={i} data-result={result}>{result}</b>)}{!side.form.length && '—'}</span>;
}

type OpenGame = (date: string, id: string) => void;
function Comparison({ history, away, home, openGame }: { history: History; away: string; home: string; openGame: OpenGame }) {
  const a = history.teams.find(team => team.code === away);
  const b = history.teams.find(team => team.code === home);
  const form = a?.form.length || b?.form.length;
  const stats = ['Points', 'Rebounds', 'Assists'];
  const compare = a && b && (form || a.scorer || b.scorer || [...a.averages, ...b.averages].some(Boolean));
  if (!compare && !history.series.length) return <p>Matchup history is unavailable.</p>;
  return <>
    {history.series.map((group, index) => <section key={index}>
      <h3>{group.title}</h3>
      <div>{group.summary}</div>
      {group.meetings.map(({ id, date, teams }) => <button type="button" className="meeting" key={id || date}
        disabled={!id} onClick={() => id && openGame(date, id)}>
        <time>{new Date(date).toLocaleDateString('en-US', {month:'short', day:'numeric', timeZone:'America/New_York'})}</time>
        <strong>{teams.map(side => side.code + ' ' + side.score).join('  ·  ')}</strong>
      </button>)}
    </section>)}
    {compare && <table>
      <thead><tr><th>{away}</th><th>Team form</th><th>{home}</th></tr></thead>
      <tbody>
        {!!form && <tr><td><Form side={a}/></td><th>Last five</th><td><Form side={b}/></td></tr>}
        {stats.map((label, i) => (a.averages[i] || b.averages[i]) &&
          <tr key={label}><td>{a.averages[i] ?? '—'}</td><th>{label} / game</th><td>{b.averages[i] ?? '—'}</td></tr>)}
        {(a.scorer || b.scorer) && <tr><td>{a.scorer || '—'}</td><th>Top scorer</th><td>{b.scorer || '—'}</td></tr>}
      </tbody>
    </table>}
    {!!form && <small>Recent results run left to right, newest last.</small>}
  </>;
}

export function showHistory(node: HTMLElement, history: History, away: string, home: string, openGame: OpenGame) {
  const root = createRoot(node);
  root.render(<Comparison history={history} away={away} home={home} openGame={openGame}/>);
  return () => root.unmount();
}
