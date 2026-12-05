const statsCache = new Map();
const statFields = { ppg: 'PTS', rpg: 'REB', apg: 'AST', bpg: 'BLK', spg: 'STL' };

function statNumber(value) {
  return value != null && String(value).trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}

function seasonLabel(year) {
  return `${year}-${String((year + 1) % 100).padStart(2, '0')}`;
}

function currentSeasonStart(now = new Date()) {
  return now.getUTCFullYear() - (now.getUTCMonth() < 9 ? 1 : 0);
}

function seasonStats(season) {
  const hit = statsCache.get(season);
  if (hit && Date.now() - hit.time < 60_000) return hit.request;
  const query = new URLSearchParams({
    LeagueID: '00', Season: season, SeasonType: 'Regular Season', PerMode: 'PerGame',
    MeasureType: 'Base', PlusMinus: 'N', PaceAdjust: 'N', Rank: 'N',
    LastNGames: '0', Month: '0', OpponentTeamID: '0', Period: '0', TeamID: '0'
  });
  for (const optional of ['College', 'Conference', 'Country', 'DateFrom', 'DateTo', 'Division', 'DraftPick', 'DraftYear', 'GameScope', 'GameSegment', 'Height', 'Location', 'Outcome', 'PORound', 'PlayerExperience', 'PlayerPosition', 'SeasonSegment', 'ShotClockRange', 'StarterBench', 'TwoWay', 'VsConference', 'VsDivision', 'Weight']) {
    query.set(optional, '');
  }
  const request = (async () => {
    const response = await fetch(`https://stats.nba.com/stats/leaguedashplayerstats?${query}`, {
      headers: { accept: 'application/json', referer: 'https://www.nba.com/', 'user-agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(4500)
    });
    if (!response.ok) throw new Error('NBA player stats unavailable');
    const data = await response.json();
    const result = data.resultSets?.find(set => set.name === 'LeagueDashPlayerStats');
    if (!result?.rowSet?.length) throw new Error('NBA player stats are empty');
    const columns = new Map(result.headers.map((header, index) => [header, index]));
    return new Map(result.rowSet.map(row => {
      const id = String(row[columns.get('PLAYER_ID')]);
      return [id, {
        id, name: row[columns.get('PLAYER_NAME')], team: row[columns.get('TEAM_ABBREVIATION')],
        games: statNumber(row[columns.get('GP')]),
        stats: Object.fromEntries(Object.entries(statFields).map(([key, column]) => [key, statNumber(row[columns.get(column)])]))
      }];
    }));
  })();
  statsCache.set(season, { time: Date.now(), request });
  return request;
}

module.exports = { currentSeasonStart, seasonLabel, seasonStats, statNumber };
