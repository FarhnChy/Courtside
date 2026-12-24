function pointsChart(rows = [], next) {
  const high = Math.max(1, ...rows.map(row => Number(row.points)));
  const chart = rows.map(row => {
    const linked = /^\d+$/.test(row.id);
    const tag = linked ? 'button' : 'div';
    const attrs = linked ? `type="button" data-past-game="${row.id}" data-day="${leagueDay(row.date)}"` : '';
    return `<${tag} ${attrs}><strong>${escapeHtml(row.points)} PTS</strong>
      <i style="height:${Math.round(Number(row.points) / high * 52)}px"></i>
      <b>${escapeHtml(row.opponent)}</b><small>${escapeHtml(leagueDay(row.date).slice(5).replace('-', '/'))}</small>
    </${tag}>`;
  }).join('');
  const upcoming = next && Date.parse(next.date) > Date.now() ? `
    <button type="button" class="secondary-action" data-next-game="${escapeHtml(next.id)}" data-day="${leagueDay(next.date)}">
      Next game · ${escapeHtml(next.name)} · ${escapeHtml(new Date(next.date).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))} →
    </button>` : '';
  return (chart ? `<section class="recent-points"><h3>Recent scoring</h3><div>${chart}</div></section>` : '') + upcoming;
}

document.querySelector('#playerProfile').addEventListener('click', event => {
  const button = event.target.closest('[data-past-game],[data-next-game]');
  if (!button) return;
  const { day, pastGame, nextGame } = button.dataset;
  document.querySelector('#playerDialog').close();
  if (pastGame) return openScoreGame(day, pastGame);
  location.hash = 'game/' + day + '/' + nextGame;
});

function addShareButton(container, hash) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary-action';
  button.textContent = 'Copy link';
  button.onclick = async () => {
    const link = location.origin + location.pathname + '#' + hash;
    try {
      await navigator.clipboard.writeText(link);
      button.textContent = 'Link copied';
    } catch { window.prompt('Copy this link', link); }
  };
  container.append(button);
}

function personalPlayers(key) {
  try {
    const items = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(items)) return items.filter(p => p && /^\d+$/.test(p.id));
  } catch {}
  return [];
}
function savePlayers(key, players) {
  try { localStorage.setItem(key, JSON.stringify(players)); }
  catch { return false; }
  renderPersonal();
  return true;
}
function renderPersonal() {
  const panel = document.querySelector('#personalPlayers');
  panel.replaceChildren();
  for (const [key,title] of [['stars','Favorite players'], ['recent','Recently viewed']]) {
    const players = personalPlayers('courtside.' + key);
    if (!players.length) continue;
    const group = document.createElement('div');
    const heading = document.createElement('h3');
    heading.textContent = title;
    group.append(heading);
    for (const player of players) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary-action';
      button.textContent = player.name;
      button.onclick = () => openPlayerProfile(player.id, player, player.teamName);
      group.append(button);
    }
    panel.append(group);
  }
  panel.parentElement.hidden = !panel.childElementCount;
}

function rememberPlayer(root, player) {
  const id = String(player.espnId || player.id);
  if (!/^\d+$/.test(id) || new URLSearchParams(location.search).has('demo')) return;
  const { name, teamName, headshot, jersey, position, height, weight, age, birthplace, college, draft } = player;
  const item = { id, name, teamName, headshot, jersey, position, height, weight, age, birthplace, college, draft };
  const others = list => list.filter(p => p.id !== id);
  savePlayers('courtside.recent', [item, ...others(personalPlayers('courtside.recent'))].slice(0,5));
  const actions = document.createElement('div');
  actions.className = 'personal-actions';
  const favorite = document.createElement('button');
  favorite.type = 'button';
  favorite.className = 'secondary-action';
  const update = () => {
    const saved = personalPlayers('courtside.stars').some(p => p.id === id);
    favorite.setAttribute('aria-pressed', String(saved));
    favorite.textContent = saved ? '★ Favorited' : '☆ Favorite';
  };
  update();
  favorite.onclick = () => {
    const list = personalPlayers('courtside.stars');
    const next = list.some(p => p.id === id) ? others(list) : [item, ...list];
    if (savePlayers('courtside.stars', next)) update();
    else favorite.textContent = 'Storage unavailable';
  };
  actions.append(favorite);
  addShareButton(actions, 'player/' + id + '/' + encodeURIComponent(name));
  root.querySelector('.player-profile-head')?.after(actions);
}

async function openSharedView() {
  const hash = location.hash;
  const game = hash.match(/^#game\/(\d{4}-\d{2}-\d{2})\/(\d+)$/);
  const player = hash.match(/^#player\/(\d{1,10})\/(.{1,240})$/);
  if (!game && !player) return;
  try {
    if (player) {
      const id = player[1];
      return await openPlayerProfile(id, {id, name:decodeURIComponent(player[2])}, 'NBA');
    }
    const [,date,id] = game;
    const payload = await (await fetchApi('/api/schedule?start=' + date + '&days=1')).json();
    if (hash !== location.hash) return;
    const match = payload.days[0]?.games.find(item => String(item.id) === id);
    if (!match) throw new Error();
    openScheduleMatchup(match, () => openScoreGame(date,id));
  } catch {
    document.querySelector('#homeDate').textContent = 'This shared link is unavailable.';
  }
}

renderPersonal();
window.addEventListener('hashchange', openSharedView);
openSharedView();
const backTop = document.querySelector('#backTop');
window.addEventListener('scroll', () => { backTop.hidden = scrollY < innerHeight; }, {passive:true});
backTop.onclick = () => window.scrollTo({top:0, behavior:motionPreference.matches ? 'instant' : 'smooth'});
