const assert = require('node:assert/strict');
const espn = require('../lib/espn');
const finance = require('../lib/finance');
const {referenceHistory,contractTerms} = require('../lib/free-agent-history');
const historyRows = referenceHistory(`
  <table id="per_game_stats"><tbody>${['BOS','OKC'].map(team => `<tr><th data-stat="year_id">2010-11</th>
    <td data-stat="team_name_abbr">${team}</td><td data-stat="comp_name_abbr">NBA</td>
    <td data-stat="games">20</td><td data-stat="pts_per_g">12.5</td></tr>`).join('')}</tbody></table>
  <table id="all_salaries"><tbody><tr><td data-stat="season">2010-11</td>
    <td data-stat="team_name"><a href="/teams/OKC/2011.html">Thunder</a></td>
    <td data-stat="salary">$123,000</td></tr></tbody></table>`);
assert.deepEqual(historyRows.map(row => row.salary), [undefined,'$123,000']);
assert.equal(historyRows[0].values.PTS, '12.5');
const signing = 'BORN: </span>Aug 28, 1986<div class="sw_playerContract__description">Jeff Green signed a 1 year, $3,634,153 contract with the Houston Rockets on Jul 9, 2025.</div>';
assert.equal(contractTerms(signing,'Jeff Green','1986-08-28')[0].total,'$3,634,153');
assert.equal(contractTerms(signing,'Jeff Green','1980-08-28').length,0);

async function checkChristmasSchedule() {
  const originalFetch = global.fetch;
  const events = [['SA','NY'], ['DEN','GS']].map(([away, home], i) => ({
    id: String(i + 1), date: '2026-12-25T17:00Z',
    competitions: [{ venue: { fullName: i ? 'Chase Center' : 'Madison Square Garden',
      address: i ? undefined : { city: 'New York', state: 'NY' } },
      competitors: [{ homeAway: 'away', team: { abbreviation: away } },
        { homeAway: 'home', team: { abbreviation: home } }] }]
  }));
  global.fetch = async () => Response.json({ events });
  try {
    const { days: [day] } = await espn.scheduleWindow('2026-12-25', 1);
    assert.equal(day.count, 5);
    assert.equal(day.games.find(game => game.id === '1').venueLocation, 'New York, NY');
    assert.equal(day.games.find(game => game.id === '1').venue, 'Madison Square Garden');
    assert.equal(day.games.find(game => game.id === '2').venue, 'Chase Center');
    assert.equal(day.games.filter(game => game.venue === '').length, 3);
  } finally {
    global.fetch = originalFetch;
  }
}
checkChristmasSchedule().catch(error => { console.error(error); process.exitCode = 1; });

const event = espn.normalizeEvent({
  id: '123456789', date: '2026-01-01T00:00Z', status: { period: 2, displayClock: '4:20', type: { state: 'in', completed: false, shortDetail: 'Q2' } },
  competitions: [{ venue: { fullName: 'Test Arena' }, competitors: [
    { homeAway: 'away', score: '51', linescores: [{ value: 25 }, { value: 26 }], team: { id: '1', abbreviation: 'AWY', name: 'Away', location: 'Away City' } },
    { homeAway: 'home', score: '49', linescores: [{ value: 20 }, { value: 29 }], team: { id: '2', abbreviation: 'HME', name: 'Home', location: 'Home City' } }
  ] }]
});
assert.equal(event.away.score, 51);
assert.deepEqual(event.home.lineScores.map(period => period.value), [20, 29]);
assert.equal(event.status.state, 'in');

const summary = espn.normalizeSummary({ boxscore: { players: [{ team: { id: '1', displayName: 'A Team' }, statistics: [{ labels: ['PTS'], athletes: [{ athlete: { id: '42', displayName: 'Test Player', jersey: '7', headshot: { href: 'https://example.com/player.png' } }, stats: ['21'] }] }] }] } });
const boxPlayer = summary.boxscore[0].sections[0].athletes[0];
assert.equal(boxPlayer.name, 'Test Player');
assert.equal(boxPlayer.headshot, 'https://example.com/player.png');
assert.equal(boxPlayer.jersey, '7');

const standings = espn.normalizeStandings({ season: { displayName: '2025-26' }, children: [{ name: 'Eastern Conference', standings: { entries: [{ team: { id: '1', abbreviation: 'AAA', displayName: 'A Team' }, stats: [
  { name: 'playoffSeed', value: 1 }, { name: 'wins', value: 60 }, { name: 'losses', value: 22 }, { name: 'winPercent', displayValue: '.732' }
] }] } }] });
assert.equal(standings.conferences[0].id, 'east');
assert.equal(standings.conferences[0].teams[0].wins, 60);

assert.equal(finance.capOverview('2026-27').secondApron, 221686000);
assert.throws(() => finance.capOverview('1900-01'), /Unsupported/);
console.log('✓ Provider normalization and finance invariants verified');

const injuryTeams = espn.normalizeInjuries({ injuries: [{ id: '9', displayName: 'Golden State Warriors', injuries: [{ athlete: { displayName: 'Player' } }] }, { id: '22', displayName: 'Portland Trail Blazers', injuries: [{ athlete: { displayName: 'Player' } }] }] });
assert.deepEqual(injuryTeams.teams.map(team => team.abbreviation), ['GSW', 'POR'], 'multiword team names should resolve to logo abbreviations');
