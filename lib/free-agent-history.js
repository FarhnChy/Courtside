const reference = 'https://www.basketball-reference.com';
const cache = new Map();
const fields = { GP:'games', MIN:'mp_per_g', PTS:'pts_per_g', REB:'trb_per_g', AST:'ast_per_g',
  STL:'stl_per_g', BLK:'blk_per_g', 'FG%':'fg_pct', '3P%':'fg3_pct', 'FT%':'ft_pct' };

function cached(key, load) {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.promise;
  const promise = load().catch(error => { cache.delete(key); throw error; });
  if (cache.size >= 150) cache.delete(cache.keys().next().value);
  cache.set(key, { promise, until:Date.now()+3600000 });
  return promise;
}

async function read(url, json = false) {
  const response = await fetch(url, {signal:AbortSignal.timeout(5000),
    headers:json ? {referer:'https://www.nba.com/', 'user-agent':'Mozilla/5.0'} : {'user-agent':'Courtside/0.2 portfolio project'}});
  if (!response.ok) throw new Error('History unavailable');
  return json ? response.json() : response.text();
}

const normalize = name => name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/\b(jr|sr|ii|iii|iv)\.?$/,'').replace(/[^a-z0-9]+/g,' ').trim();
const text = html => html.replace(/<[^>]+>/g,'').replace(/&#x27;|&#39;/g,"'").trim();

async function playerPage(id, name) {
  const last = normalize(name).split(' ').pop();
  if (!last) return null;
  const directory = '/players/' + last[0] + '/';
  const links = await cached(directory, async () => {
    const html = await read(reference + directory);
    return [...html.matchAll(/href="(\/players\/[a-z]\/[a-z0-9]+\.html)">([^<]+)<\/a>/gi)]
      .map(([,path,label]) => ({path, name:normalize(text(label))}));
  });
  const paths = [...new Set(links.filter(row => row.name === normalize(name)).map(row => row.path))];
  for (const path of paths.slice(0,3)) {
    const html = await read(reference + path);
    // Names identify candidates only. Confirm the NBA ID before attaching salaries.
    if (html.includes('nba.com/player/' + id + '/')) return {html,url:reference + path};
  }
  return null;
}

function rows(html, table) {
  const start = html.indexOf('id="' + table + '"');
  if (start < 0) return [];
  const body = html.slice(start, html.indexOf('</table>', start)).split('<tbody>')[1] || '';
  return [...body.split('</tbody>')[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(match => {
    const cells = [...match[1].matchAll(/<t[hd][^>]*data-stat="(\w+)"[^>]*>([\s\S]*?)<\/t[hd]>/g)];
    return Object.fromEntries(cells.map(([,key,value]) => [key, value]));
  });
}

function referenceHistory(html) {
  const pay = new Map();
  for (const row of rows(html,'all_salaries')) {
    const team = row.team_name?.match(/\/teams\/([A-Z]{3})\//)?.[1];
    const salary = text(row.salary || '');
    if (team && /^\$[\d,]+$/.test(salary)) pay.set(text(row.season || '') + team, salary);
  }
  return rows(html,'per_game_stats').filter(row => row.comp_name_abbr && text(row.comp_name_abbr) === 'NBA' && row.games)
    .map(row => {
      const season = text(row.year_id);
      const team = text(row.team_name_abbr);
      const values = Object.fromEntries(Object.entries(fields).map(([label,key]) => {
        const raw = text(row[key] || '');
        return [label,raw && label.endsWith('%') ? (Number(raw)*100).toFixed(1) : raw || '—'];
      }));
      return {season,team,values,salary:pay.get(season + team)};
    });
}

function nbaHistory(data, id) {
  const set = data?.resultSets?.find(group => group.name === 'SeasonTotalsRegularSeason');
  return (set?.rowSet || []).filter(row => String(row[set.headers.indexOf('PLAYER_ID')]) === id).map(row => {
    const get = key => row[set.headers.indexOf(key)];
    const values = Object.fromEntries(Object.keys(fields).map(label => {
      const value = get(label.replace('%','_PCT'));
      return [label, value == null ? '—' : label.endsWith('%') ? (value*100).toFixed(1) : value];
    }));
    return {season:get('SEASON_ID'),team:get('TEAM_ABBREVIATION'),values};
  });
}

function contractTerms(html, name, birth) {
  const born = html.match(/BORN:\s*<\/span>([A-Za-z]+ \d+, \d{4})/i)?.[1];
  if (!birth || !born || Date.parse(born + ' UTC') !== Date.parse(birth)) return [];
  const terms = [];
  for (const [,body] of html.matchAll(/class="sw_playerContract__description"[^>]*>([\s\S]*?)<\/div>/g)) {
    const match = text(body).match(/^(.+?) signed a (\d+(?:-\d+)?) year, (\$[\d,]+) contract with the (.+?) on ([A-Za-z]+ \d+, \d{4})/);
    if (!match || normalize(match[1]) !== normalize(name)) continue;
    const [, ,years,total,team,date] = match;
    terms.push({years,total,team,date});
  }
  return terms.sort((a,b) => Date.parse(b.date)-Date.parse(a.date));
}

function freeAgentHistory(id, name) {
  return cached(id + ':' + name, async () => {
    const slug = normalize(name).replaceAll(' ','-');
    const source = 'https://www.salaryswish.com/players/' + slug;
    const page = playerPage(id,name).catch(()=>null);
    const contracts = read(source).catch(()=>'');
    const nba = read('https://stats.nba.com/stats/playercareerstats?LeagueID=00&PerMode=PerGame&PlayerID='+id,true).catch(()=>null);
    const ref = await page;
    const history = ref ? referenceHistory(ref.html) : [];
    const result = history.length ? history : nbaHistory(await nba,id);
    const terms = contractTerms(await contracts,name,ref?.html.match(/data-birth="([\d-]+)"/)?.[1]);
    if (!result.length && !terms.length) throw new Error('No history available');
    return {history:result, source:history.length ? ref.url : 'https://www.nba.com/player/'+id,
      contracts:terms, contractSource:terms.length ? source : null};
  });
}
module.exports = { freeAgentHistory, referenceHistory, contractTerms, nbaHistory };
