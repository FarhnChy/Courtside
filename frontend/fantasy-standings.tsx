import { createRoot, type Root } from 'react-dom/client';

interface Standing {
  id: string;
  name: string;
  wins: number;
  losses: number;
  ties: number;
  points: number;
}

interface LeagueStandings {
  completedWeeks: number;
  rows: Standing[];
}

const points = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

function Standings({ completedWeeks, rows }: LeagueStandings) {
  return (
    <>
      <h2>Standings</h2>
      <p>{completedWeeks} completed matchup weeks. Points include finalized weeks only.</p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Team</th>
              <th scope="col">W</th>
              <th scope="col">L</th>
              <th scope="col">T</th>
              <th scope="col">Points</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id}>
                <th scope="row">{row.name}</th>
                <td>{row.wins}</td>
                <td>{row.losses}</td>
                <td>{row.ties}</td>
                <td>{points.format(row.points)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

let root: Root | undefined;
let currentContainer: HTMLElement | undefined;

export function renderStandings(container: HTMLElement, standings: LeagueStandings) {
  if (!root || container !== currentContainer) {
    unmountStandings();
    root = createRoot(container);
    currentContainer = container;
  }
  root.render(<Standings {...standings} />);
}

export function unmountStandings() {
  root?.unmount();
  root = undefined;
  currentContainer = undefined;
}
