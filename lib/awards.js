const { currentSeasonStart, seasonLabel, seasonStats } = require('./nba-player-stats');

const origin = 'https://www.nba.com';
const snapshot = require('../data/awardLeaders.json');
const categories = { ppg: 'Points', bpg: 'Blocks', apg: 'Assists', rpg: 'Rebounds', spg: 'Steals' };
const lastLeaders = new Map();
const sources = [
  { id: 'mvp', title: 'MVP ladder', category: '/news/category/kia-race-to-the-mvp-ladder' },
  { id: 'rookie', title: 'Rookie of the Year', category: '/news/category/kia-rookie-ladder' }
];
const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const entities = { amp: '&', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', quot: '"', ndash: '–', mdash: '—', ccaron: 'č', cacute: 'ć' };

function text(html) {
  return html.replace(/<[^>]*>/g, '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] !== '#') return entities[code] ?? match;
    const point = code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point <= 0x10ffff ? String.fromCodePoint(point) : match;
  }).replace(/\s+/g, ' ').trim();
}

function ladderArticles(html, id) {
  const pattern = new RegExp(`^/news/kia-${id}-ladder-([a-z]+)-(\\d{1,2})-(\\d{4})/?$`);
  const articles = new Map();
  for (const match of html.matchAll(/\bhref=["']([^"']+)["']/gi)) {
    let url;
    try { url = new URL(match[1], origin); } catch (_) { continue; }
    if (url.origin !== origin) continue;
    const slug = url.pathname.match(pattern);
    if (!slug) continue;
    const month = months.indexOf(slug[1].slice(0, 3));
    if (month < 0) continue;
    const date = new Date(Date.UTC(Number(slug[3]), month, Number(slug[2]))).toISOString().slice(0, 10);
    const link = url.origin + url.pathname;
    articles.set(link, { url: link, date });
  }
  return [...articles.values()].sort((a, b) => b.date.localeCompare(a.date));
}

function parseLadder(html) {
  const headings = [...html.matchAll(/<h([2-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi)];
  const players = [];
  for (const [index, heading] of headings.entries()) {
    const title = text(heading[2]).match(/^(\d+)\.\s+(.+?),\s+(.+)$/);
    if (!title || Number(title[1]) !== players.length + 1) continue;
    const section = html.slice(heading.index + heading[0].length, headings[index + 1]?.index);
    const statsBlock = [...section.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .find(match => /^Season stats\s*:/i.test(text(match[1])));
    const id = (heading[2] + (statsBlock?.[1] || '')).match(/(?:nba\.com)?\/player\/(\d+)\b/)?.[1];
    const stats = statsBlock ? text(statsBlock[1]).replace(/^Season stats\s*:\s*/i, '') : '';
    players.push({ rank: Number(title[1]), player: title[2], team: title[3], stats, id });
    if (players.length === 5) break;
  }
  return players;
}

async function getPage(url) {
  const response = await fetch(url, {
    headers: { accept: 'text/html', 'user-agent': 'Courtside/0.2 portfolio project' },
    signal: AbortSignal.timeout(4500)
  });
  if (!response.ok) throw new Error('NBA.com ladder unavailable');
  return response.text();
}

// Keep a dated edition available when a deployment starts during a publisher outage.
const editions = [
  { id: 'mvp', date: '2026-12-04', url: `${origin}/news/kia-mvp-ladder-dec-4-2026`, players: [
    ['Victor Wembanyama', 'San Antonio Spurs', '31 PPG · 12.5 RPG · 3.8 BPG', '1641705'],
    ['Luka Dončić', 'Los Angeles Lakers', '36.3 PPG · 6.6 RPG · 7.9 APG', '1629029'],
    ['Giannis Antetokounmpo', 'Miami Heat', '28.5 PPG · 12.9 RPG · 5.1 APG', '203507'],
    ['Alperen Sengun', 'Houston Rockets', '22 PPG · 8.9 RPG · 7.2 APG', '1630578'],
    ['Nikola Jokić', 'Denver Nuggets', '24.1 PPG · 11.2 RPG · 8.9 APG', '203999']
  ] },
  { id: 'rookie', date: '2026-12-02', url: `${origin}/news/kia-rookie-ladder-december-2-2026`, players: [
    ['Darius Acuff Jr.', 'Sacramento Kings', '25.2 PPG · 3.5 RPG · 7.2 APG', '1643411'],
    ['Yaxel Lendeborg', 'Golden State Warriors', '19.4 PPG · 7.4 RPG · 3.6 APG', '1642865'],
    ['Cameron Boozer', 'Memphis Grizzlies', '16.6 PPG · 9.2 RPG · 5.3 APG', '1643409'],
    ['Darryn Peterson', 'Utah Jazz', '16.4 PPG · 4.5 RPG · 3.9 APG', '1643408'],
    ['AJ Dybantsa', 'Washington Wizards', '16.7 PPG · 7.1 RPG · 3.1 APG', '1643407']
  ] }
];
const saved = new Map(editions.map(edition => [edition.id, {
  ...sources.find(source => source.id === edition.id),
  ...edition,
  players: edition.players.map(([player, team, stats, id], index) => ({ player, team, stats, id, rank: index + 1 }))
}]));
let request;
let lastCheck = 0;
function statLeaders(rows, season) {
  return Object.entries(categories).map(([key, title]) => {
    // Rank each category separately so missing stats never count as zero.
    const players = rows.filter(row => row.games > 0 && Number.isFinite(row.stats[key]))
      .sort((a, b) => b.stats[key] - a.stats[key] || a.name.localeCompare(b.name))
      .slice(0, 5)
      .map(({ id, name, team, stats }, index) => ({
        id, player: name, team, rank: index + 1, stats: stats[key].toFixed(1) + ' ' + key.toUpperCase()
      }));
    return {
      id: key, title, players, stale: !players.length,
      url: `${origin}/stats/players/traditional?Season=${season}&PerMode=PerGame`
    };
  });
}

async function completeLeaders(groups, year) {
  const season = seasonLabel(year);
  let backup;
  if (groups.some(group => group.players.length < 5)) {
    try {
      const response = await fetch(`https://site.web.api.espn.com/apis/site/v3/sports/basketball/nba/leaders?season=${year + 1}&seasontype=2&limit=5`, {
        signal: AbortSignal.timeout(3000)
      });
      if (response.ok) {
        const data = await response.json();
        if (Number(data.requestedSeason?.year) === year + 1 && Array.isArray(data.leaders?.categories)) {
          backup = data.leaders.categories;
        }
      }
    } catch { /* Use the last complete rankings for this season. */ }
  }
  return groups.map(group => {
    const key = season + ':' + group.id;
    const date = new Date().toISOString().slice(0,10);
    if (group.players.length === 5) {
      lastLeaders.set(key, { ...group, date });
      return group;
    }
    const category = backup?.find(entry => entry.name === group.title.toLowerCase() + 'PerGame');
    if (Array.isArray(category?.leaders)) {
      const players = category.leaders.filter(row => row?.athlete?.displayName && /^\d+$/.test(row.athlete.id) && Number.isFinite(row.value))
        .slice(0,5).map(({athlete,team,value}, index) => ({
          rank: index + 1, player: athlete.displayName, team: team?.abbreviation,
          espnId: athlete.id, stats: value.toFixed(1) + ' ' + group.id.toUpperCase()
        }));
      if (players.length === 5) {
        const result = { ...group, players, stale:false, source:'ESPN', url:'https://www.espn.com/nba/stats/player' };
        lastLeaders.set(key, { ...result, date });
        return result;
      }
    }
    const savedGroup = lastLeaders.get(key);
    if (savedGroup) return { ...savedGroup, stale:true };
    if (snapshot.season !== season) return group;
    const players = snapshot[group.id].map(([id,player,team,value], index) => ({
      rank:index + 1, id, player, team, stats:value.toFixed(1) + ' ' + group.id.toUpperCase()
    }));
    return { ...group, players, date:snapshot.date, stale:true };
  });
}

function loadAwards() {
  if (request && Date.now() - lastCheck < 50_000) return request;
  lastCheck = Date.now();
  request = (async () => {
    const thisSeason = currentSeasonStart();
    const currentStats = seasonStats(seasonLabel(thisSeason)).catch(() => new Map());
    const editorial = sources.map(async source => {
      const category = origin + source.category;
      try {
        const latest = ladderArticles(await getPage(category), source.id)[0];
        if (!latest) throw new Error('Latest ladder link unavailable');
        const original = saved.get(source.id);
        if (original?.date > latest.date) return { ...original, stale: true };
        if (original?.url === latest.url) return original;
        const players = parseLadder(await getPage(latest.url));
        if (players.length < 5) throw new Error('Incomplete ladder');
        const stats = await currentStats;
        const byName = new Map([...editions.flatMap(edition => edition.players.map(([name,,,id]) => [name,id])),
          ...[...stats.values()].map(row => [row.name, row.id])]);
        const ladder = { ...source, ...latest, players: players.map(player => {
          const id = player.id || byName.get(player.player);
          return { ...player, id, teamCode:stats.get(id)?.team };
        }) };
        saved.set(source.id, ladder);
        return ladder;
      } catch (_) {
        const original = saved.get(source.id);
        return original ? { ...original, stale: true } : { ...source, url: category, players: [], stale: true };
      }
    });
    const leaders = await completeLeaders(statLeaders([...(await currentStats).values()], seasonLabel(thisSeason)), thisSeason);
    return { ladders: [...await Promise.all(editorial), ...leaders] };
  })();
  return request;
}

module.exports = { statLeaders, completeLeaders, loadAwards, ladderArticles, parseLadder };
