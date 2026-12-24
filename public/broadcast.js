// The NBA schedule day can differ from the viewer's calendar date after midnight.
function leagueDay(date) {
  if (!Number.isFinite(Date.parse(date))) return '';
  return new Date(date).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

function eventRibbon(day, games) {
  let theme, label;
  if (day.endsWith('-12-25')) [theme, label] = ['holiday', 'Christmas Day'];
  else if (day.endsWith('-12-31')) [theme, label] = ['new-year', 'New Year’s Eve'];
  else if (day.endsWith('-01-01')) [theme, label] = ['new-year', 'New Year’s Day'];
  else if (day >= '2027-02-19' && day <= '2027-02-21') [theme, label] = ['phoenix', 'All-Star · Phoenix 2027'];
  else if (games.some(game => game?.postseason)) [theme, label] = ['postseason', 'NBA Playoffs'];
  else return '';
  return `<div class="event-ribbon ${theme}"><strong>${label}</strong></div>`;
}

function periodName(period) {
  return period > 4 ? (period === 5 ? 'OT' : (period - 4) + 'OT') : 'Q' + period;
}

function paintScores(root, games) {
  root.innerHTML = eventRibbon(isoDate(live.date), games.map(game => game.raw));
  for (const card of document.querySelectorAll('.score-card')) {
    const game = games.find(item => String(item.id) === card.dataset.id);
    if (!game?.raw) continue;
    const status = game.raw.status;
    if (status.period > 4) {
      card.classList.add('overtime');
      card.querySelector('.score-meta span:last-child').textContent = periodName(status.period);
    }
    if (game.raw.postseason) card.classList.add('playoff-game');
  }
}

async function loadMatchupHistory(dialog, game) {
  const node = dialog.querySelector('.matchup-history');
  if (!/^\d+$/.test(game.id)) return;
  node.innerHTML = loadingState();
  try {
    const [module, response] = await Promise.all([
      import('./generated/matchup.js'), fetch('/api/games/' + game.id)
    ]);
    if (!response.ok) throw new Error();
    const { matchup } = await response.json();
    if (!matchup) throw new Error();
    if (!node.isConnected || !dialog.open) return;
    const dispose = module.showHistory(node, matchup, game.away.abbreviation, game.home.abbreviation, (date, id) => {
      dialog.close();
      openScoreGame(leagueDay(date), id);
    });
    dialog.addEventListener('close', dispose, { once: true });
  } catch {
    node.textContent = 'Matchup history is unavailable right now.';
  }
}

function renderGameNight(games, stale) {
  const root = document.querySelector('#homeGames');
  const favorite = game => hubState.favoriteTeam && [game.away, game.home].some(team => String(team.id) === hubState.favoriteTeam);
  const rank = game => (favorite(game) ? 5 : 0) + ({in: 3, pre: 2, post: 1}[game.status.state] || 0);
  const strength = game => {
    if (game.status.state === 'in') return -Math.abs(game.away.score - game.home.score);
    return [game.away,game.home].reduce((sum,team) => {
      const [wins,losses] = String(team.record).split('-').map(Number);
      return sum + (wins / (wins + losses) || 0);
    },0);
  };
  const sorted = [...games].sort((a,b) => rank(b) - rank(a) || strength(b) - strength(a));
  const count = state => games.filter(game => game.status.state === state).length;
  const heading = document.querySelector('#homeGamesTitle');
  heading.textContent = 'Today in the NBA';
  const date = dateValue(new Date());
  const banner = document.querySelector('#homeRibbon');
  banner.innerHTML = eventRibbon(date, games);
  document.querySelector('#homeTotals').textContent = games.length
    ? [games.length + (games.length === 1 ? ' game' : ' games'), count('in') && !stale ? count('in') + ' live' : '', count('pre') ? count('pre') + ' upcoming' : '', count('post') ? count('post') + ' final' : '', stale ? 'Saved scores' : 'Updated ' + new Date().toLocaleTimeString('en-US',{ hour:'numeric', minute:'2-digit' })].filter(Boolean).join(' · ')
    : '';
  if (!games.length) {
    root.innerHTML = '<p>No games today. <a href="#schedule">See the next tipoff →</a></p>';
    return;
  }
  const focused = root.contains(document.activeElement) ? document.activeElement.dataset.homeId : null;
  root.innerHTML = sorted.slice(0,4).map((game,index) => {
    const { away, home, status } = game;
    const side = (team, opponent) => `<span class="home-side ${status.completed && Number(team.score) > Number(opponent.score) ? 'won' : ''}">
      ${logo(team.abbreviation, 'mini-logo')}<strong>${escapeHtml(team.displayName || team.abbreviation)}</strong>
      ${status.state !== 'pre' ? '<b>' + escapeHtml(team.score ?? '—') + '</b>' : ''}</span>`;
    const color = team => /^#[a-f0-9]{6}$/i.test(team.color) ? team.color : '#475982';
    const spotlight = index === 0;
    return `<button class="home-game${spotlight ? ' featured-game' : ''}" data-home-id="${escapeHtml(game.id)}" ${status.completed ? '' : 'aria-haspopup="dialog"'}
      style="--away:${color(away)};--home:${color(home)}">
      ${spotlight ? '<span class="featured-label">' + (favorite(game) ? 'Your team' : 'Game of the night') + '</span>' : ''}
      <span class="game-kicker ${!stale && status.state === 'in' ? 'on-air' : ''}">${favorite(game) ? '★ ' : ''}${escapeHtml(statusLabel(status))}</span>
      ${side(away,home)}${side(home,away)}
      <span class="game-link">${escapeHtml(game.venue || 'Matchup details')} →</span></button>`;
  }).join('');
  root.querySelectorAll('.home-game').forEach((button,i) => {
    const game = sorted[i];
    const open = () => openScoreGame(date, game.id);
    button.onclick = game.status.completed ? open : () => openScheduleMatchup(game, open);
    if (button.dataset.homeId === focused) button.focus({preventScroll:true});
  });
}

async function openScoreGame(date, id) {
  activateView('scores');
  await selectScoreDate(date);
  const game = games.find(item => String(item.id) === String(id));
  if (!game || isoDate(live.date) !== date) return;
  await showScoreDetails(game);
}

async function showScoreDetails(game) {
  selected = game;
  renderCards();
  enhanceScoreCards();
  await loadGame(game.id);
  if (selected?.id !== game.id || !document.querySelector('#scores').classList.contains('active-view')) return;
  const center = document.querySelector('#gameCenter');
  center.focus({preventScroll:true});
  center.scrollIntoView({block:'start', behavior:motionPreference.matches ? 'instant' : 'smooth'});
}
