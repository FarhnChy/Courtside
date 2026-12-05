const { currentSeasonStart, seasonLabel, seasonStats } = require('./nba-player-stats');

const origin = 'https://www.nba.com';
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
    ['Darius Acuff Jr.', 'Sacramento Kings', '25.2 PPG · 3.5 RPG · 7.2 APG'],
    ['Yaxel Lendeborg', 'Golden State Warriors', '19.4 PPG · 7.4 RPG · 3.6 APG'],
    ['Cameron Boozer', 'Memphis Grizzlies', '16.6 PPG · 9.2 RPG · 5.3 APG'],
    ['Darryn Peterson', 'Utah Jazz', '16.4 PPG · 4.5 RPG · 3.9 APG'],
    ['AJ Dybantsa', 'Washington Wizards', '16.7 PPG · 7.1 RPG · 3.1 APG']
  ] }
];
const saved = new Map(editions.map(edition => [edition.id, {
  ...sources.find(source => source.id === edition.id),
  ...edition,
  players: edition.players.map(([player, team, stats, id], index) => ({ player, team, stats, id, rank: index + 1 }))
}]));
let request;
let lastCheck = 0;
function loadAwards() {
  if (request && Date.now() - lastCheck < 50_000) return request;
  lastCheck = Date.now();
  request = (async () => {
    const thisSeason = currentSeasonStart();
    const currentStats = seasonStats(seasonLabel(thisSeason)).catch(() => new Map());
    const previousStats = seasonStats(seasonLabel(thisSeason - 1)).catch(() => new Map());
    const editorial = sources.map(async source => {
      const category = origin + source.category;
      try {
        const latest = ladderArticles(await getPage(category), source.id)[0];
        if (!latest) throw new Error('Latest ladder link unavailable');
        const original = saved.get(source.id);
        if (original?.date > latest.date) return { ...original, stale: true };
        if (original?.url === latest.url) return original;
        const players = parseLadder(await getPage(latest.url));
        if (!players.length) return { ...source, ...latest, players, note: 'Read the rankings on NBA.com.' };
        const stats = await currentStats;
        const byName = new Map([...stats.values()].map(row => [row.name, row.id]));
        const ladder = { ...source, ...latest, players: players.map(player => ({ ...player, id: player.id || byName.get(player.player) })) };
        saved.set(source.id, ladder);
        return ladder;
      } catch (_) {
        const original = saved.get(source.id);
        return original ? { ...original, stale: true } : { ...source, url: category, players: [], stale: true };
      }
    });
    const improvement = (async () => {
      const [current, previous] = await Promise.all([currentStats, previousStats]);
      const title = 'Most Improved Player';
      const note = 'Scoring growth · PPG gain since last season, with at least 10 games this season and 20 last season.';
      const season = seasonLabel(thisSeason);
      const url = `${origin}/stats/players/traditional?Season=${season}&PerMode=PerGame`;
      const players = [...current.values()].flatMap(player => {
        const prior = previous.get(player.id);
        if (player.games < 10 || !prior || prior.games < 20 || player.stats.ppg == null || prior.stats.ppg == null) return [];
        const gain = player.stats.ppg - prior.stats.ppg;
        return gain > 0 ? [{ ...player, player: player.name, gain, stats: `${player.stats.ppg.toFixed(1)} PPG · +${gain.toFixed(1)} vs. last season` }] : [];
      }).sort((a, b) => b.gain - a.gain || a.player.localeCompare(b.player)).slice(0, 5)
        .map(({ id, player, team, stats }, index) => ({ id, player, team, stats, rank: index + 1 }));
      if (!current.size || !previous.size) {
        const original = saved.get('improvement');
        if (original) return { ...original, stale: true };
      }
      const ladder = { id: 'improvement', title, note, url, players, stale: !current.size || !previous.size };
      if (players.length) saved.set('improvement', ladder);
      return ladder;
    })();
    return { ladders: await Promise.all([...editorial, improvement]) };
  })();
  return request;
}

module.exports = { loadAwards, ladderArticles, parseLadder };
