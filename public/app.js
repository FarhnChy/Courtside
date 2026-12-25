const teams = {
  BOS:{name:'Celtics',city:'Boston',color:'#087a52'},NYK:{name:'Knicks',city:'New York',color:'#f58426'},
  CLE:{name:'Cavaliers',city:'Cleveland',color:'#7b1636'},MIL:{name:'Bucks',city:'Milwaukee',color:'#1d684b'},
  OKC:{name:'Thunder',city:'Oklahoma City',color:'#1677c8'},DEN:{name:'Nuggets',city:'Denver',color:'#fdb827'},
  LAL:{name:'Lakers',city:'Los Angeles',color:'#552583'},GSW:{name:'Warriors',city:'Golden State',color:'#1d428a'},
  MIN:{name:'Timberwolves',city:'Minnesota',color:'#0c2340'},PHX:{name:'Suns',city:'Phoenix',color:'#e56020'},
  ORL:{name:'Magic',city:'Orlando',color:'#178bd1'},PHI:{name:'76ers',city:'Philadelphia',color:'#d9283e'}
};
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
async function fetchApi(url) {
  let lastError;
  for(let attempt=0;attempt<2;attempt++)try{const response=await window.fetch(url);if(!response.ok)throw new Error(`Request failed (${response.status})`);try{localStorage.setItem(`apiCache:${url}`,await response.clone().text())}catch(_){}return response}catch(error){lastError=error}
  let cached;try{cached=localStorage.getItem(`apiCache:${url}`)}catch(_){}if(cached!=null)return new Response(cached,{status:200,headers:{'content-type':'application/json','x-courtside-cache':'stale'}});throw lastError;
}
const loadingState = (kind='cards') => `<div class="loading-state ${kind}" aria-label="Loading content" aria-busy="true">${Array.from({length:kind==='table'?6:3},(_,index)=>`<span class="skeleton skeleton-${index}"></span>`).join('')}</div>`;
const errorState = (message,retry) => `<div class="empty-state designed-empty"><strong>${escapeHtml(message)}</strong><span>Live data could not be refreshed. Saved data will appear automatically when available.</span><button class="secondary-action" data-retry="${retry}">Try again</button></div>`;
function sourceBadge(source, label = 'Source') {
  return `<span class="source-badge"><strong>${escapeHtml(label)}</strong>${escapeHtml(source || 'Courtside model')}</span>`;
}
const savedHub = (() => { try { return JSON.parse(localStorage.getItem('courtsideHub') || '{}') || {}; } catch (_) { return {}; } })();
let offerWelcome = !Object.keys(savedHub).length;
const hubState = {
  theme: savedHub.theme === 'light' ? 'light' : 'dark',
  favoriteTeam: savedHub.favoriteTeam || '',
  profileImage: savedHub.profileImage || '',
  fantasy: savedHub.fantasy || null,
  watchFrequency: savedHub.watchFrequency || '',
  fantasyInterest: savedHub.fantasyInterest || '',
  notifications: { games:false, injuries:false, moves:false, ...(savedHub.notifications || {}) },
  teams: []
};
const saveHub = () => { try { localStorage.setItem('courtsideHub', JSON.stringify({ theme:hubState.theme, favoriteTeam:hubState.favoriteTeam, profileImage:hubState.profileImage, fantasy:hubState.fantasy, watchFrequency:hubState.watchFrequency, fantasyInterest:hubState.fantasyInterest, notifications:hubState.notifications })); } catch (_) {} };
function applyTheme(theme) {
  hubState.theme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = hubState.theme;
  document.querySelector('meta[name="theme-color"]').content = hubState.theme === 'light' ? '#f4f6fa' : '#09111f';
  document.querySelectorAll('[data-theme-choice]').forEach(button=>button.classList.toggle('active',button.dataset.themeChoice===hubState.theme));
  saveHub();
}
let switchAudio;
function playThemeClick(light) {
  const Audio = window.AudioContext;
  if (!Audio) return;
  try {
    switchAudio ||= new Audio();
    const context = switchAudio;
    context.resume().catch(() => {});
    const length = Math.ceil(context.sampleRate * .075);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const time = i / context.sampleRate;
      const first = Math.exp(-time * 190);
      const second = time < .027 ? 0 : Math.exp(-(time - .027) * 230) * .42;
      samples[i] = (Math.random() * 2 - 1) * (first + second);
    }
    const click = context.createBufferSource();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = light ? 3200 : 1800;
    const volume = context.createGain();
    volume.gain.value = .1;
    click.buffer = buffer;
    click.connect(filter).connect(volume).connect(context.destination);
    click.start();
  } catch (_) { /* The theme still switches when audio is unavailable. */ }
}
function updateHubIdentity() {
  const favorite = hubState.teams.find(team=>String(team.id)===String(hubState.favoriteTeam));
  const applyProfilePreview = (container, image) => {
    const hasImage = Boolean(hubState.profileImage);
    if (container) container.classList.toggle('has-profile-image', hasImage);
    if (image) {
      image.hidden = !hasImage;
      image.toggleAttribute('hidden', !hasImage);
      if (hasImage) image.src = hubState.profileImage;
      else image.removeAttribute('src');
    }
  };
  applyProfilePreview(document.querySelector('#userHubButton'), document.querySelector('#brandAccountImage'));
  applyProfilePreview(document.querySelector('#hubProfilePreview'), document.querySelector('#hubProfileImage'));
  const open = document.querySelector('#openFavoriteTeam'); open.disabled = !favorite;
  open.textContent = favorite ? `Open ${favorite.abbreviation || 'team'} page` : 'Open team page';
  renderFavoriteDashboard();
}
function populateFavoriteTeams(teamList) {
  hubState.teams = teamList;
  const picker = document.querySelector('#favoriteTeam');
  picker.innerHTML = '<option value="">No favorite selected</option>' + teamList.map(team=>`<option value="${escapeHtml(team.id)}">${escapeHtml(team.displayName)}</option>`).join('');
  picker.value = hubState.favoriteTeam;
  updateHubIdentity();
  if (offerWelcome && teamList.length && !document.querySelector('dialog[open]')) {
    offerWelcome = false;
    const welcomeTeam = document.querySelector('#welcomeTeam');
    welcomeTeam.append(...teamList.map(team => new Option(team.displayName, team.id)));
    document.querySelector('#welcomeDialog').showModal();
  }
}
applyTheme(hubState.theme);
updateHubIdentity();
document.querySelector('#userHubButton').onclick=()=>{document.querySelector('#userHubDialog').showModal()};
document.querySelector('#closeUserHub').onclick=()=>document.querySelector('#userHubDialog').close();
document.querySelector('#userHubDialog').onclick=event=>{if(event.target===event.currentTarget)event.currentTarget.close()};
document.querySelector('#fantasyHubButton').onclick=()=>{window.location.href='/fantasy.html'};
document.querySelectorAll('[data-theme-choice]').forEach(button => button.onclick = event => {
  const theme = button.dataset.themeChoice;
  if (theme === hubState.theme) return;
  applyTheme(theme);
  if (event.isTrusted) playThemeClick(theme === 'light');
  if (!motionPreference.matches) button.animate?.([{ opacity: .68 }, { opacity: 1 }], 160);
});
document.querySelector('#favoriteTeam').onchange=event=>{hubState.favoriteTeam=event.target.value;saveHub();updateHubIdentity()};
document.querySelector('#openFavoriteTeam').onclick=()=>{if(hubState.favoriteTeam){document.querySelector('#userHubDialog').close();openTeamRoster(hubState.favoriteTeam)}};
document.querySelector('#openBracketTool').onclick=()=>{document.querySelector('#userHubDialog').close();bracketState.mode='custom';renderPredict();activateView('predict')};
document.querySelector('#profileImageInput').onchange=event=>{const file=event.target.files?.[0];if(!file)return;if(!file.type.startsWith('image/'))return;const reader=new FileReader();reader.onload=()=>{hubState.profileImage=String(reader.result||'');saveHub();updateHubIdentity()};reader.readAsDataURL(file)};
document.querySelector('#clearProfileImage').onclick=()=>{hubState.profileImage='';document.querySelector('#profileImageInput').value='';saveHub();updateHubIdentity()};
document.querySelectorAll('[data-notification]').forEach(input=>{input.checked=Boolean(hubState.notifications[input.dataset.notification]);input.onchange=()=>{hubState.notifications[input.dataset.notification]=input.checked;saveHub();document.querySelector('#notificationNote').textContent='Preferences saved. Alerts are delivered while Courtside is open.'}});
const welcomeDialog = document.querySelector('#welcomeDialog');
document.querySelector('#skipWelcome').onclick = () => welcomeDialog.close();
document.querySelector('#welcomePreferences').onsubmit = async event => {
  event.preventDefault();
  const preferences = new FormData(event.currentTarget);
  const team = preferences.get('team');
  if (team && preferences.has('alerts') && 'Notification' in window) {
    try {
      const permission = await Notification.requestPermission();
      const enabled = permission === 'granted';
      document.querySelectorAll('[data-notification]').forEach(input => {
        input.checked = enabled;
        hubState.notifications[input.dataset.notification] = enabled;
      });
    } catch (_) { /* Leave alerts off when permission cannot be requested. */ }
  }
  hubState.favoriteTeam = team;
  hubState.watchFrequency = preferences.get('frequency');
  hubState.fantasyInterest = preferences.get('fantasy');
  document.querySelector('#favoriteTeam').value = team;
  saveHub();
  updateHubIdentity();
  welcomeDialog.close();
};
const games=[
 {id:1,away:'BOS',home:'NYK',as:87,hs:84,status:'LIVE',detail:'Q4 · 6:42',records:['44–16','38–22'],prob:[61,39]},
 {id:2,away:'DEN',home:'OKC',as:112,hs:118,status:'FINAL',detail:'Final',records:['40–21','48–12'],prob:[0,100]},
 {id:3,away:'LAL',home:'GSW',as:null,hs:null,status:'UPCOMING',detail:'10:00 PM',records:['36–24','34–27'],prob:[46,54]}
];
let selected=games[0], dayOffset=0;
const scheduleHub = { days:[], teams:[], retrievedAt:null, source:'ESPN public scoreboard', query:{ start:'', days:'7', team:'all', status:'all' } };
const teamCode = code => {
  const aliases = { NO:'NOP', NY:'NYK', GS:'GSW', SA:'SAS', UTAH:'UTA', WSH:'WAS', PHO:'PHX' };
  return aliases[String(code).toUpperCase()] || String(code).toUpperCase();
};
const teamLogoPath = code => {
  const normalized = teamCode(code);
  return `team-logos/${normalized.toLowerCase()}.png`;
};
const logo=(code,cls='team-logo')=>`<img class="${cls} real-team-logo" src="${escapeHtml(teamLogoPath(code))}" alt="${escapeHtml(teams[code]?.name||code)} logo">`;
function dateValue(date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`}
function visibleDateValues(){return Array.from({length:7},(_,index)=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+index-3+dayOffset);return dateValue(d)})}
function renderDates() {
  const root = document.querySelector('#dates');
  root.innerHTML = visibleDateValues().map((value, index) => {
    const date = new Date(`${value}T12:00:00`);
    return `<button class="date ${index === 3 ? 'active' : ''}" data-score-date="${value}" aria-pressed="${index === 3}"><span>${date.toLocaleDateString('en-US', { weekday: 'short' })}</span><strong>${date.getDate()}</strong></button>`;
  }).join('');
}
document.querySelector('#dates').onclick = event => {
  const button = event.target.closest('[data-score-date]');
  if (button) selectScoreDate(button.dataset.scoreDate);
};
function scheduleStatusLabel(status = {}) { return status.completed ? 'Final' : status.state === 'in' ? 'Live' : 'Scheduled'; }
function scheduleGameTime(game) {
  const date = new Date(game.date);
  return Number.isFinite(date.getTime()) ? date.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}) : game.status?.detail || 'TBD';
}
function scheduleTeamOption(code) { return `<option value="${escapeHtml(code)}">${escapeHtml(teamName(code))}</option>`; }
function openScheduleMatchup(game, openCenter) {
  const dialog = document.querySelector('#matchupDialog');
  const name = side => escapeHtml(side.displayName || teamName(side.abbreviation));
  const date = new Date(game.date).toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' });
  const score = game.status.state === 'pre' ? 'at' : `${game.away.score ?? '—'} – ${game.home.score ?? '—'}`;
  dialog.innerHTML = `
    ${eventRibbon(leagueDay(game.date), [game])}
    <form method="dialog"><button class="dialog-close" aria-label="Close matchup" autofocus>×</button></form>
    <p class="eyebrow">${escapeHtml(date)} · ${escapeHtml(scheduleGameTime(game))} · ${escapeHtml(game.status.state === 'in' ? statusLabel(game.status) : scheduleStatusLabel(game.status))}</p>
    <h2 id="matchupTitle">
      <span>${logo(game.away.abbreviation)}${name(game.away)}</span>
      <strong>${escapeHtml(score)}</strong>
      <span>${logo(game.home.abbreviation)}${name(game.home)}</span>
    </h2>
    <div class="matchup-venue">
      <strong>${escapeHtml(game.venue || 'Arena TBD')}</strong>
      <div>${escapeHtml(game.venueLocation || 'Location TBD')}</div>
      <small>Home team · ${name(game.home)}</small>
    </div>
    <div class="matchup-history" aria-live="polite"></div>
    <div class="schedule-actions">
      ${document.querySelector('#scheduleWatch').innerHTML}
      ${String(game.id).startsWith('released-') ? '' : '<button class="secondary-action" type="button">Open Game Center</button>'}
    </div>`;
  dialog.querySelector('.secondary-action')?.addEventListener('click', () => {
    dialog.close();
    openCenter();
  });
  dialog.showModal();
  loadMatchupHistory(dialog, game);
  if (/^\d+$/.test(game.id)) addShareButton(dialog.querySelector('.schedule-actions'), 'game/' + leagueDay(game.date) + '/' + game.id);
}

function renderScheduleHub() {
  const root=document.querySelector('#scheduleHub'); if(!root)return;
  const start=document.querySelector('#scheduleStart'); const range=document.querySelector('#scheduleRange'); const team=document.querySelector('#scheduleTeam'); const status=document.querySelector('#scheduleStatus');
  if(start&&!start.value)start.value=scheduleHub.query.start||dateValue(new Date());
  if(range)range.value=scheduleHub.query.days;
  if(status)status.value=scheduleHub.query.status;
  const allTeams=[...new Set(scheduleHub.days.flatMap(day=>day.games.flatMap(game=>[game.away.abbreviation,game.home.abbreviation]).filter(Boolean)).map(teamCode))].sort();
  if (scheduleHub.query.team !== 'all' && !allTeams.includes(scheduleHub.query.team)) allTeams.push(scheduleHub.query.team);
  scheduleHub.teams=allTeams;
  if(team){const current=scheduleHub.query.team;team.innerHTML='<option value="all">All teams</option>'+allTeams.map(scheduleTeamOption).join('');team.value=allTeams.includes(current)?current:'all';scheduleHub.query.team=team.value}
  const gamesByDay=scheduleHub.days.map(day=>({
    ...day,
    games:day.games.filter(game=>(scheduleHub.query.team==='all'||teamCode(game.away.abbreviation)===scheduleHub.query.team||teamCode(game.home.abbreviation)===scheduleHub.query.team)&&(scheduleHub.query.status==='all'||game.status.state===scheduleHub.query.status))
  })).filter(day=>day.games.length);
  const total = scheduleHub.days.reduce((sum, day) => sum + day.count, 0);
  document.querySelector('#scheduleTimestamp').innerHTML = `${total} game${total === 1 ? '' : 's'} loaded - ${sourceBadge(scheduleHub.source,'Schedule')}`;
  root.innerHTML = gamesByDay.length ? `<div class="schedule-days">${gamesByDay.map(day=>`<section class="schedule-day">${eventRibbon(day.date, day.games)}<div class="schedule-day-head"><button class="schedule-date-jump" data-schedule-date="${escapeHtml(day.date)}">${new Date(`${day.date}T12:00:00`).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}</button><span>${day.games.length} game${day.games.length===1?'':'s'}</span></div>${day.games.map(game=>`<article class="schedule-game"><time>${escapeHtml(scheduleGameTime(game))}</time><button type="button" class="schedule-matchup" aria-haspopup="dialog">${logo(game.away.abbreviation,'mini-logo')}<strong>${escapeHtml(game.away.abbreviation)}${game.status.state === 'pre' ? '' : ' ' + escapeHtml(game.away.score ?? '—')}</strong><span>at</span>${logo(game.home.abbreviation,'mini-logo')}<strong>${escapeHtml(game.home.abbreviation)}${game.status.state === 'pre' ? '' : ' ' + escapeHtml(game.home.score ?? '—')}</strong></button><div class="schedule-context"><span class="${game.status.state === 'in' ? 'on-air' : ''}">${escapeHtml(game.status.state === 'in' ? statusLabel(game.status) : scheduleStatusLabel(game.status))}</span><strong>${escapeHtml(game.venue || 'Arena TBD')}</strong><small>Home team · ${escapeHtml(game.home.displayName || game.home.abbreviation)}</small><div class="schedule-actions"><button class="secondary-action schedule-view-game" type="button" data-game-date="${escapeHtml(day.date)}" data-game-id="${escapeHtml(game.id)}">View game</button>${document.querySelector('#scheduleWatch').innerHTML}</div></div></article>`).join('')}</section>`).join('')}</div>` : '<div class="empty-state designed-empty"><strong>No games match these filters</strong><span>Change the team, status, date, or range to see released games.</span></div>';
  const visibleGames = gamesByDay.flatMap(day => day.games);
  root.querySelectorAll('.schedule-game').forEach((row, index) => {
    const matchup = row.querySelector('.schedule-matchup');
    const view = row.querySelector('.schedule-view-game');
    const game = visibleGames[index];
    if (game.status.completed) matchup.removeAttribute('aria-haspopup');
    const open = () => {
      if (game.status.completed) return openScoreGame(view.dataset.gameDate, game.id);
      matchup.focus({ preventScroll: true });
      openScheduleMatchup(game, () => view.click());
    };
    row.onclick = event => {
      if (!event.target.closest('.schedule-actions')) open();
    };
    view.onclick = async () => {
      if (String(game.id).startsWith('released-')) return open();
      await openScoreGame(view.dataset.gameDate, game.id);
    };
  });
  root.querySelectorAll('[data-schedule-date]').forEach(item=>item.onclick=()=>{selectScoreDate(item.dataset.scheduleDate);activateView('scores')});
}
let scheduleRequest = 0;
async function loadScheduleHub() {
  const request = ++scheduleRequest;
  const start=document.querySelector('#scheduleStart')?.value || scheduleHub.query.start || dateValue(new Date());
  const days=document.querySelector('#scheduleRange')?.value || scheduleHub.query.days;
  scheduleHub.query={...scheduleHub.query,start,days,team:document.querySelector('#scheduleTeam')?.value||scheduleHub.query.team,status:document.querySelector('#scheduleStatus')?.value||scheduleHub.query.status};
  document.querySelector('#scheduleHub').innerHTML=loadingState('table');
  try{const response=await fetchApi(`/api/schedule?start=${scheduleHub.query.start}&days=${scheduleHub.query.days}`);if(!response.ok)throw new Error('Schedule unavailable');const payload=await response.json();if(request!==scheduleRequest)return;scheduleHub.days=payload.days;scheduleHub.retrievedAt=payload.retrievedAt;scheduleHub.source=payload.source;renderScheduleHub()}catch(_){if(request!==scheduleRequest)return;document.querySelector('#scheduleHub').innerHTML=errorState('Released schedule is temporarily unavailable','schedule')}
}
function renderCards(){document.querySelector('#scoreGrid').innerHTML=games.map(g=>`<article class="score-card ${selected.id===g.id?'selected':''}" data-id="${g.id}"><div class="score-meta"><span class="${g.status==='LIVE'?'live':''}">${g.detail}</span><span>${g.status==='UPCOMING'?'MATCHUP':'NBA'}</span></div>${teamLine(g.away,g.records[0],g.as,g.status==='FINAL'&&g.as>g.hs)}${teamLine(g.home,g.records[1],g.hs,g.status==='FINAL'&&g.hs>g.as)}</article>`).join('');}
function teamLine(code,record,score,winner){return `<div class="team-row ${winner?'winner':''}"><button class="score-team-link" data-score-team="${escapeHtml(teams[code]?.id||'')}" aria-label="Open ${escapeHtml(teams[code]?.city||code)} roster">${logo(code)}</button><div><div class="team-name">${teams[code].city} <span class="team-full">${teams[code].name}</span>${record && record !== '—' ? ` <span class="team-card-record">(${escapeHtml(record)})</span>` : ''}</div></div><div class="team-score">${score??'—'}</div></div>`}
const shots=[['made',18,48],['miss',28,20],['made',37,67],['miss',48,87],['made',55,35],['made',64,71],['miss',73,17],['made',82,50],['miss',89,82],['made',43,13],['miss',67,43],['made',32,81]];
const plays=[['6:42','J. Brunson','Driving layup made · 2 PTS'],['7:03','J. Tatum','25-foot three missed'],['7:18','K. Porziņģis','Defensive rebound'],['7:31','M. Bridges','Personal foul · 3rd'],['7:46','J. Brown','Pullup jumper made · 2 PTS']];
function renderGame(){const g=selected,a=teams[g.away],h=teams[g.home];document.querySelector('#gameCenter').innerHTML=`<div class="panel-title"><h2>Game center</h2><span class="pill">${g.detail}</span></div><div class="game-scoreboard"><div class="big-team">${logo(g.away,'team-logo big-logo')}<div><strong>${a.name}</strong><div class="record">${g.records[0]}</div></div></div><div><div class="score-main">${g.as??'—'}<small>–</small>${g.hs??'—'}</div><div class="status-live">${g.status==='LIVE'?'● LIVE · '+g.detail:g.detail}</div></div><div class="big-team">${logo(g.home,'team-logo big-logo')}<div><strong>${h.name}</strong><div class="record">${g.records[1]}</div></div></div></div><div class="prob"><div class="prob-labels"><span>${g.away} ${g.prob[0]}%</span><span>LIVE WIN PROBABILITY</span><span>${g.home} ${g.prob[1]}%</span></div><div class="prob-bar"><span style="width:${g.prob[0]}%"></span><span style="width:${g.prob[1]}%"></span></div></div><div class="tabs"><button class="active">Shot chart</button><button>Team stats</button><button>Box score</button><button>Play-by-play</button></div><div class="court-wrap"><div class="court"><span class="hoop"></span>${shots.map(s=>`<span class="shot ${s[0]}" style="left:${s[1]}%;top:${s[2]}%">${s[0]==='made'?'○':'×'}</span>`).join('')}</div><div class="play-list">${plays.map(p=>`<div class="play"><time>${p[0]}</time><div><strong>${p[1]}</strong>${p[2]}</div></div>`).join('')}</div></div>`}
let scoreInjuryReport = null;
function scoreInjuryRow(item) {
  const name = item.player || 'Unknown player';
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  const photo = item.headshot || (/^\d+$/.test(item.athleteId || '')
    ? `https://a.espncdn.com/i/headshots/nba/players/full/${item.athleteId}.png` : '');
  return `<li><span class="injury-avatar" aria-hidden="true">${escapeHtml(initials)}${photo ? `<img src="${escapeHtml(photo)}" alt="" loading="lazy">` : ''}</span><span>${escapeHtml(name)}</span><strong>${escapeHtml(item.status)}</strong></li>`;
}
function renderScoreInjuries() {
  const root = document.querySelector('#injuries');
  const gameTeams = selected ? [selected.away, selected.home] : [];
  const sections = gameTeams.map(code => {
    const team = teams[code];
    const report = scoreInjuryReport?.find(entry => entry.abbreviation === code ||
      (entry.id != null && team.id != null && String(entry.id) === String(team.id)));
    const injuries = report?.injuries || [];
    const summary = injuries.length
      ? `<ul>${injuries.slice(0, 3).map(scoreInjuryRow).join('')}</ul>`
      : `<p>${scoreInjuryReport ? 'No players listed.' : 'Report unavailable.'}</p>`;
    return `<section class="score-injury-team"><h3>${escapeHtml(team.city)} ${escapeHtml(team.name)}</h3>${summary}<button type="button" class="team-summary-link" data-score-injuries="${escapeHtml(code)}">View injury report <span aria-hidden="true">→</span></button></section>`;
  }).join('');
  const note = selected?.status === 'FINAL' ? '<p class="empty-state compact-empty">These are current reports. Game-day participation appears in the recap when available.</p>' : '';
  root.innerHTML = `<div class="panel-title"><h2>Current injuries</h2></div>${note}${sections || '<p class="empty-state compact-empty">Select a game to see its teams.</p>'}`;
  root.querySelectorAll('.injury-avatar img').forEach(image => {
    image.onerror = () => image.remove();
  });
  root.querySelectorAll('[data-score-injuries]').forEach(button => {
    button.onclick = () => openTeamInjuries({ abbreviation: button.dataset.scoreInjuries });
  });
}
function renderSide() {
  document.querySelector('#leaders').innerHTML = '<div class="panel-title"><h2>Game leaders</h2></div><div class="empty-state compact-empty">Select a game to see its leaders.</div>';
  renderScoreInjuries();
}
const standings=[['CLE',49,11,'.817','—','8–2'],['BOS',44,16,'.733','5.0','7–3'],['NYK',38,22,'.633','11.0','6–4'],['MIL',35,25,'.583','14.0','7–3'],['ORL',33,28,'.541','16.5','5–5'],['PHI',31,29,'.517','18.0','6–4']];
function renderStandings(){document.querySelector('#standingsTable').innerHTML=`<table class="standings-table"><thead><tr><th>#</th><th>Team</th><th>W</th><th>L</th><th>PCT</th><th>GB</th><th>L10</th></tr></thead><tbody>${standings.map((r,i)=>`<tr><td>${i+1}</td><td>${logo(r[0],'mini-logo')}<b>${teams[r[0]].city} ${teams[r[0]].name}</b></td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td></tr>`).join('')}</tbody></table>`}
const match=(a,ap,b,bp)=>`<div class="matchup"><div class="fav"><span>${a}</span><b>${ap}%</b></div><div><span>${b}</span><span>${bp}%</span></div></div>`;
const bracketStoreKey = 'courtsideBracketsBySeason';
function loadBracketSeasons() {
  try {
    const saved = JSON.parse(localStorage.getItem(bracketStoreKey) || '{}');
    if (saved && saved.seasons) return saved;
    const legacy = JSON.parse(localStorage.getItem('courtsideBracket') || '{}');
    return { seasons:{}, legacyPicks:legacy };
  } catch (_) { return { seasons:{} }; }
}
const bracketState={mode:'model',season:null,currentSeason:null,store:loadBracketSeasons(),picks:{}};
const seasonLabel = value => String(value || '').match(/^\d{4}-\d{2}$/)?.[0] || String(value || 'Current season');
function ensureBracketSeason(season, conferences, useLegacy=false) {
  const key = seasonLabel(season);
  if (!bracketState.store.seasons[key]) {
    bracketState.store.seasons[key] = { picks:useLegacy ? (bracketState.store.legacyPicks || {}) : {}, conferences:conferences || null, createdAt:new Date().toISOString() };
    delete bracketState.store.legacyPicks;
  } else if (conferences) bracketState.store.seasons[key].conferences = conferences;
  return key;
}
function saveBracket() {
  const entry = bracketState.store.seasons[bracketState.season];
  if (entry) entry.picks = bracketState.picks;
  localStorage.setItem(bracketStoreKey, JSON.stringify(bracketState.store));
  localStorage.removeItem('courtsideBracket');
}
function selectBracketSeason(season) {
  bracketState.season = season;
  bracketState.picks = bracketState.store.seasons[season]?.picks || {};
}
function renderActualPlayoffs(actual) {
  const roundHtml = actual.rounds.map(round => `<section class="actual-playoff-round"><h3>${escapeHtml(round.name)}</h3>${round.series.map(series => `<article class="actual-series"><small>${escapeHtml(series.conference)}</small>${series.teams.slice().sort((a,b)=>b.wins-a.wins).map(team => `<div class="${String(team.id)===String(series.winner)?'series-winner':''}">${team.logo?`<img src="${escapeHtml(team.logo)}" alt="">`:''}<span>${team.seed?`${team.seed}. `:''}${escapeHtml(team.displayName)}</span><strong>${team.wins}</strong></div>`).join('')}</article>`).join('')}</section>`).join('');
  return `<div class="bracket-intro"><div><p class="eyebrow">${escapeHtml(actual.season)} · FINAL RESULTS</p><h2>Actual playoff bracket</h2><p>This archived tree shows the completed series and real winners from ESPN's postseason results.</p></div></div><div class="actual-playoff-tree">${roundHtml}</div>`;
}
async function loadActualBracket(season) {
  const entry=bracketState.store.seasons[season];
  if(!entry||entry.actual||season===bracketState.currentSeason)return;
  const root=document.querySelector('#bracket');
  root.innerHTML='<div class="empty-state">Loading actual playoff results…</div>';
  try {
    const endYear=Number(season.slice(0,4))+1;
    const response=await fetchApi(`/api/playoffs?season=${endYear}`);
    if(!response.ok)throw new Error();
    entry.actual=await response.json(); saveBracket(); renderPredict();
  } catch (_) { root.innerHTML='<div class="empty-state">Actual playoff results are unavailable for this season.</div>'; }
}
function bracketWinner(key,a,b){const pick=bracketState.picks[key];return pick&&(String(pick)===String(a?.id)||String(pick)===String(b?.id))?(String(pick)===String(a?.id)?a:b):null}
function bracketLoser(key,a,b){const winner=bracketWinner(key,a,b);return winner?(String(winner.id)===String(a?.id)?b:a):null}
function bracketMatch(key,a,b,label){return `<article class="user-match"><small>${label}</small>${[a,b].map(team=>team?`<button class="${String(bracketState.picks[key])===String(team.id)?'picked':''}" data-bracket-key="${key}" data-bracket-team="${escapeHtml(team.id)}">${team.logo?`<img src="${escapeHtml(team.logo)}" alt="">`:''}<span>${escapeHtml(team.seed?`${team.seed}. ${team.displayName}`:team.displayName)}</span></button>`:'<button disabled><span>Winner TBD</span></button>').join('')}</article>`}
function bracketRound(title, className, matches) {
  const connectors = className === 'first-round'
    ? '<span class="round-connector connector-top"></span><span class="round-connector connector-bottom"></span>'
    : className === 'semifinal-round'
      ? '<span class="round-connector connector-single"></span>'
      : '';
  return `<div class="bracket-round ${className}"><h4>${title}</h4>${matches.join('')}${connectors}</div>`;
}
function conferenceBracket(conference) {
  const seeded = conference.teams.slice(0, 10);
  const [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10] = seeded;
  const prefix = conference.id;
  const pi7 = bracketWinner(`${prefix}-pi7`, s7, s8);
  const pi7loser = bracketLoser(`${prefix}-pi7`, s7, s8);
  const pi9 = bracketWinner(`${prefix}-pi9`, s9, s10);
  const pi8 = bracketWinner(`${prefix}-pi8`, pi7loser, pi9);
  const r1a = bracketWinner(`${prefix}-r1a`, s1, pi8);
  const r1b = bracketWinner(`${prefix}-r1b`, s4, s5);
  const r1c = bracketWinner(`${prefix}-r1c`, s3, s6);
  const r1d = bracketWinner(`${prefix}-r1d`, s2, pi7);
  const semi1 = bracketWinner(`${prefix}-semi1`, r1a, r1b);
  const semi2 = bracketWinner(`${prefix}-semi2`, r1c, r1d);
  const champion = bracketWinner(`${prefix}-final`, semi1, semi2);
  const playIn = [
    bracketMatch(`${prefix}-pi7`, s7, s8, '7–8 game'),
    bracketMatch(`${prefix}-pi9`, s9, s10, '9–10 game'),
    bracketMatch(`${prefix}-pi8`, pi7loser, pi9, 'For No. 8 seed')
  ].join('');
  const rounds = [
    bracketRound('First round', 'first-round', [
      bracketMatch(`${prefix}-r1a`, s1, pi8, '1 vs 8'),
      bracketMatch(`${prefix}-r1b`, s4, s5, '4 vs 5'),
      bracketMatch(`${prefix}-r1c`, s3, s6, '3 vs 6'),
      bracketMatch(`${prefix}-r1d`, s2, pi7, '2 vs 7')
    ]),
    bracketRound('Semifinals', 'semifinal-round', [
      bracketMatch(`${prefix}-semi1`, r1a, r1b, 'Conference semifinal'),
      bracketMatch(`${prefix}-semi2`, r1c, r1d, 'Conference semifinal')
    ]),
    bracketRound('Final', 'conference-final-round', [
      bracketMatch(`${prefix}-final`, semi1, semi2, 'Conference final')
    ])
  ].join('');
  return { champion, html: `<section class="conference-bracket bracket-${escapeHtml(conference.id)}"><h3>${escapeHtml(conference.name)}</h3><div class="bracket-stage play-in-stage"><h4>Play-in</h4><div class="play-in-grid">${playIn}</div></div><div class="bracket-rounds actual-bracket">${rounds}</div></section>` };
}
function renderPredict() {
  const bracket = document.querySelector('#bracket');
  const card = document.querySelector('#modelCard');
  document.querySelectorAll('[data-predict-mode]').forEach(button => {
    button.classList.toggle('active', button.dataset.predictMode === bracketState.mode);
  });
  document.querySelector('#resetBracket').hidden = bracketState.mode !== 'custom';
  document.querySelector('#bracketSeasonControls').hidden = bracketState.mode !== 'custom';
  document.querySelector('.predict-grid').classList.toggle('custom-bracket-mode', bracketState.mode === 'custom');

  if (bracketState.mode === 'model') {
    bracket.innerHTML = '<div class="empty-state feature-hold"><strong>Playoff model coming later</strong><br>This section will use current rosters, standings, injuries, and team strength once the model is ready.</div>';
    card.hidden = false;
    card.innerHTML = '<div class="empty-state feature-hold"><strong>No forecast published</strong><br>There is currently no title favorite or championship probability.</div>';
    return;
  }

  const liveConferences = liveStandings.data?.conferences;
  if (liveConferences?.every(conference => conference.teams.length >= 10)) {
    const incomingSeason = seasonLabel(liveStandings.data.season || currentSeasonEndYear());
    const isFirstSeason = !Object.keys(bracketState.store.seasons).length;
    bracketState.currentSeason = ensureBracketSeason(incomingSeason, liveConferences, isFirstSeason);
    if (!bracketState.season) selectBracketSeason(bracketState.currentSeason);
    saveBracket();
  }
  const seasonPicker = document.querySelector('#bracketSeason');
  const seasons = Object.keys(bracketState.store.seasons).sort().reverse();
  seasonPicker.innerHTML = seasons.map(season => `<option value="${escapeHtml(season)}" ${season===bracketState.season?'selected':''}>${escapeHtml(season)}${season===bracketState.currentSeason?' · Current':''}</option>`).join('');
  const selectedEntry = bracketState.store.seasons[bracketState.season];
  if (bracketState.season !== bracketState.currentSeason) {
    document.querySelector('#resetBracket').hidden = true;
    card.hidden = true;
    if (selectedEntry?.actual) bracket.innerHTML = renderActualPlayoffs(selectedEntry.actual);
    else loadActualBracket(bracketState.season);
    return;
  }
  const conferences = selectedEntry?.conferences;
  if (!conferences?.every(conference => conference.teams.length >= 10)) {
    bracket.innerHTML = '<div class="empty-state designed-empty"><strong>Bracket seeding is loading</strong><span>The top 10 teams in each conference will appear when standings are available.</span></div>';
    card.hidden = true;
    return;
  }

  // Keep the current round in view when a pick redraws the bracket.
  const scrollLeft = bracket.querySelector('.playoff-bracket-layout')?.scrollLeft || 0;
  const east = conferenceBracket(conferences.find(item => item.id === 'east'));
  const west = conferenceBracket(conferences.find(item => item.id === 'west'));
  const champion = bracketWinner('nba-final', east.champion, west.champion);
  bracket.innerHTML = `<div class="bracket-intro"><div><p class="eyebrow">${escapeHtml(bracketState.season)} · SAVED ON THIS DEVICE</p><h2>My playoff bracket</h2><p>East and West feed into the NBA Finals. Pick play-in winners first, then advance teams through each side.</p></div>${champion ? `<div class="bracket-champion">${champion.logo ? `<img src="${escapeHtml(champion.logo)}" alt="">` : ''}<span>Your champion</span><strong>${escapeHtml(champion.displayName)}</strong></div>` : ''}</div><div class="bracket-jumps">
    <button data-side="left-side">West</button><button data-side="nba-finals">Finals</button><button data-side="right-side">East</button>
  </div><div class="playoff-bracket-layout"><div class="bracket-side left-side">${west.html}</div><section class="nba-finals">
    <svg class="finals-cup" viewBox="0 0 100 128" aria-hidden="true">
      <defs><linearGradient id="gold"><stop stop-color="#a05f1f"/><stop offset=".43" stop-color="#fff6bd"/><stop offset="1" stop-color="#bd7929"/></linearGradient></defs>
      <g fill="url(#gold)"><path d="M29 53h43L54 105H29zM21 108h58v12H21z"/><circle cx="50" cy="35" r="32"/></g>
      <path d="M20 25Q54 53 80 44M42 5Q35 37 58 65M22 49Q58 43 66 8M29 11Q65 10 78 51" fill="none" stroke="#794516" stroke-width="2"/>
    </svg><h3>NBA Finals</h3>${bracketMatch('nba-final', west.champion, east.champion, 'NBA championship')}</section><div class="bracket-side right-side">${east.html}</div></div>`;
  card.hidden = true;
  const layout = bracket.querySelector('.playoff-bracket-layout');
  layout.scrollLeft = scrollLeft;
  bracket.querySelectorAll('[data-side]').forEach(button => {
    button.onclick = () => {
      const side = layout.querySelector('.' + button.dataset.side);
      side.scrollIntoView({ inline: 'center', block: 'nearest', behavior: motionPreference.matches ? 'instant' : 'smooth' });
    };
  });
  bracket.querySelectorAll('[data-bracket-key]').forEach(button => {
    button.onclick = () => {
      bracketState.picks[button.dataset.bracketKey] = button.dataset.bracketTeam;
      saveBracket();
      renderPredict();
      bracket.querySelector(`[data-bracket-key="${CSS.escape(button.dataset.bracketKey)}"].picked`)?.focus({ preventScroll: true });
    };
  });
}
const initials = name => String(name || 'NBA').split(' ').map(part => part[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
function teamName(code) {
  const team = teams[code] || {};
  return [team.city, team.name].filter(Boolean).join(' ') || code;
}

let awardsRequest;
function loadAwardLadders() {
  if (awardsRequest) return awardsRequest;
  awardsRequest = (async () => {
    const root = document.querySelector('#futuresGrid');
    try {
      const response = await fetchApi('/api/awards');
      if (!response.ok) throw new Error('Awards unavailable');
      const { ladders } = await response.json();
      const markup = ladders.map(ladder => {
        const players = ladder.players.map(player => {
          const team = hubState.teams?.find(team => team.displayName === player.team);
          const code = team?.abbreviation || player.teamCode || player.team;
          const mark = /^[A-Z]{2,4}$/.test(code || '') ? `<img class="race-mark" src="${escapeHtml(teamLogoPath(code))}" alt="">` : '';
          const photo = /^\d+$/.test(player.id || '') ? `https://cdn.nba.com/headshots/nba/latest/1040x760/${player.id}.png`
            : /^\d+$/.test(player.espnId || '') ? `https://a.espncdn.com/i/headshots/nba/players/full/${player.espnId}.png` : '';
          const headshot = photo ? `<img class="mvp-headshot" loading="lazy" src="${photo}" alt="">` : '';
          return `<div class="seed-chance-row">${mark}<span class="standing-rank">${escapeHtml(player.rank)}</span><span class="award-headshot" aria-hidden="true"><span>${escapeHtml(initials(player.player))}</span>${headshot}</span><div><strong>${escapeHtml(player.player)}</strong><small>${escapeHtml([player.team, player.stats].filter(Boolean).join(' · '))}</small></div></div>`;
        }).join('');
        const heading = ladder.id === 'ppg' ? '<h2 class="leaders-heading">Top 5 · Per game</h2>' : '';
        return `${heading}<section class="panel award-watch-card awards-sources"><div class="panel-title"><h2>${escapeHtml(ladder.title)}</h2></div>${ladder.note ? `<p class="muted">${escapeHtml(ladder.note)}</p>` : ''}${ladder.stale ? `<p class="muted">${players ? `Showing saved rankings${ladder.date ? ' · ' + escapeHtml(ladder.date) : ''}.` : 'Rankings temporarily unavailable.'}</p>` : ''}${players}<a class="source-link" href="${escapeHtml(ladder.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(ladder.source || 'NBA.com')} source ↗</a></section>`;
      }).join('');
      if (root.dataset.markup !== markup) {
        root.innerHTML = markup;
        root.dataset.markup = markup;
        root.querySelectorAll('img').forEach(image => { image.onerror = () => image.remove(); });
      }
    } catch (_) {
      if (!root.dataset.markup) root.innerHTML = '<p class="empty-state">Awards are temporarily unavailable.</p>';
    }
  })().finally(() => { awardsRequest = null; });
  return awardsRequest;
}

const viewRoutes = { home:'homeView', fantasy:'fantasyImpact', scores:'scores', schedule:'scheduleView', standings:'standings', teams:'teamsView', injuries:'injuriesView', moves:'transactionsView', finance:'teamsView', 'free-agents':'freeAgentsView', predict:'predict', awards:'futures', futures:'futures' };
const routeForView = viewId => Object.entries(viewRoutes).find(([,id]) => id === viewId)?.[0] || 'home';
const mainNav = document.querySelector('#nav');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
let homeRequest;


function loadHomeSummary() {
  if (homeRequest) return;
  const today = new Date();
  document.querySelector('#homeDate').textContent = today.toLocaleDateString('en-US', { dateStyle: 'full' });
  homeRequest = (async () => {
    try {
      const response = await fetchApi(`/api/scoreboard?date=${dateValue(today)}`);
      if (!response.ok) throw new Error('Scores unavailable');
      renderGameNight((await response.json()).games, response.headers.get('x-courtside-cache') === 'stale');
    } catch (_) {
      document.querySelector('#homeGames').innerHTML = '<p class="muted">Today’s scores are temporarily unavailable.</p>';
    }
  })().finally(() => { homeRequest = null; });
}

function positionNavIndicator() {
  const active = mainNav.querySelector('button.active');
  if (!active) {
    mainNav.style.setProperty('--tab-width', '0px');
    return;
  }
  mainNav.style.setProperty('--tab-left', `${active.offsetLeft}px`);
  mainNav.style.setProperty('--tab-width', `${active.offsetWidth}px`);
}

function animateArrival(element, distance, duration) {
  if (motionPreference.matches || !element.animate) return;
  element.animate(
    [{ transform: `translateX(${distance})`, opacity: .55 }, { transform: 'translateX(0)', opacity: 1 }],
    { duration, easing: 'cubic-bezier(.22, 1, .36, 1)' }
  );
}

function activateView(viewId, updateUrl = true) {
  const target = document.querySelector(`#${viewId}`) || document.querySelector('#scores');
  const tabs = [...mainNav.querySelectorAll('button')];
  const previous = tabs.findIndex(button => button.classList.contains('active'));
  const next = tabs.findIndex(button => button.dataset.view === target.id);
  document.querySelectorAll('.view').forEach(view => view.classList.toggle('active-view', view === target));
  document.querySelector('.date-strip').hidden = target.id !== 'scores';
  tabs.forEach(button => {
    const active = button.dataset.view === target.id;
    button.classList.toggle('active', active);
    button.setAttribute('aria-current', active ? 'page' : 'false');
    if (active) button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  positionNavIndicator();
  document.querySelector('.brand-logo-link').setAttribute('aria-current', target.id === 'homeView' ? 'page' : 'false');
  if (target.id === 'homeView') loadHomeSummary();
  if (target.id === 'futures') loadAwardLadders();
  if (updateUrl && previous !== next) animateArrival(target, next > previous ? '16px' : '-16px', 260);
  if (updateUrl) history.pushState({ view: target.id }, '', `#${routeForView(target.id)}`);
}
mainNav.querySelectorAll('button').forEach(button => button.onclick = () => {
  if (!button.classList.contains('active')) window.scrollTo({ top: 0, behavior: 'instant' });
  activateView(button.dataset.view);
});
const openRoute = () => activateView(viewRoutes[location.hash.slice(1)] || 'homeView', false);
document.querySelector('.brand-logo-link').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'instant' }));
window.addEventListener('hashchange', openRoute);
openRoute();
const navResize = new ResizeObserver(positionNavIndicator);
navResize.observe(mainNav);
mainNav.querySelectorAll('button').forEach(button => navResize.observe(button));
requestAnimationFrame(() => mainNav.classList.add('nav-ready'));
document.querySelectorAll('[data-predict-mode]').forEach(button=>button.onclick=()=>{bracketState.mode=button.dataset.predictMode;renderPredict()});
document.querySelector('#resetBracket').onclick=()=>{bracketState.picks={};saveBracket();renderPredict()};
document.querySelector('#bracketSeason').onchange=event=>{selectBracketSeason(event.target.value);renderPredict()};
document.querySelector('#addPastBracket').onclick=async()=>{
  const value=prompt('Enter the past NBA season (for example, 2024-25):');
  if(!value)return;
  const match=value.trim().match(/^(\d{4})-(\d{2})$/);
  if(!match||Number(match[2])!==(Number(match[1])+1)%100){alert('Use a season like 2024-25.');return;}
  const label=match[0];
  if(bracketState.store.seasons[label]){selectBracketSeason(label);renderPredict();return;}
  try{
    const response=await fetchApi(`/api/playoffs?season=${Number(match[1])+1}`);
    if(!response.ok)throw new Error();
    const payload=await response.json();
    if(!payload.rounds?.length)throw new Error();
    ensureBracketSeason(label,null);
    bracketState.store.seasons[label].actual=payload;
    selectBracketSeason(label);saveBracket();renderPredict();
  }catch(_){alert('That season\'s standings are not available right now.');}
};
renderDates();loadScheduleHub();renderCards();renderGame();renderSide();renderStandings();renderPredict();

// Live data layer. The demo above remains an offline fallback.
const live = { date: new Date(), timer: null, summaries: new Map(), source: 'demo' };
const isoDate = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
function selectScoreDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  const next = new Date(year, month - 1, day, 12);
  const direction = value.localeCompare(dateValue(live.date));
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const restoreFocus = document.activeElement?.matches('#dates .date');
  live.date = next;
  dayOffset = Math.round((next - today) / 86400000);
  if (direction) renderDates();
  if (direction) {
    const dates = document.querySelector('#dates');
    dates.getAnimations?.().forEach(animation => animation.cancel());
    animateArrival(dates, direction > 0 ? '9%' : '-9%', 290);
  }
  if (restoreFocus) document.querySelector('#dates .date.active')?.focus({ preventScroll: true });
  return loadScoreboard();
}
const statusLabel = status => status.state === 'in' && status.period ? `${periodName(status.period)} · ${status.clock}` : status.detail;

function installLiveGames(payload) {
  const restoreId = live.restoreId;
  delete live.restoreId;
  document.querySelector('#scoreRibbon').innerHTML = '';
  const previousScores = new Map(games.map(game => [String(game.id), game]));
  if (!payload.games.length) {
    games.splice(0, games.length);
    selected = null;
    document.querySelector('#scoreGrid').innerHTML = '<div class="empty-state designed-empty schedule-empty"><strong>No NBA games scheduled</strong><span>This date is clear. Browse another day or catch up around the league.</span><div><button class="secondary-action" data-empty-view="transactionsView">Latest moves</button><button class="secondary-action" data-empty-view="standings">Standings</button></div></div>';
    document.querySelector('#gameCenter').innerHTML = '<div class="empty-state designed-empty"><strong>Nothing on the scoreboard today</strong><span>Game details will appear here as soon as a matchup is selected.</span></div>';
    document.querySelector('#leaders').innerHTML = '<div class="panel-title"><h2>Game leaders</h2><span class="pill">PTS</span></div><div class="empty-state compact-empty">No game is selected.</div>';
    renderScoreInjuries();
    return;
  }
  const normalized = payload.games.map(game => {
    for (const side of [game.away, game.home]) teams[side.abbreviation] = { id: side.id, name: side.name, city: side.city, color: side.color, logo: side.logo };
    return { id: game.id, away: game.away.abbreviation, home: game.home.abbreviation, as: game.status.state === 'pre' ? null : game.away.score, hs: game.status.state === 'pre' ? null : game.home.score, status: game.status.state === 'in' ? 'LIVE' : game.status.completed ? 'FINAL' : 'UPCOMING', detail: statusLabel(game.status), records: [game.away.record, game.home.record], prob: [50,50], raw: game };
  });
  const previousId = selected?.id;
  games.splice(0, games.length, ...normalized);
  selected = games.find(game => String(game.id) === String(restoreId ?? previousId)) || games[0];
  renderCards(); enhanceScoreCards(); loadGame(selected.id, String(previousId) === String(selected.id));
  document.querySelectorAll('.score-card').forEach(card => {
    const old = previousScores.get(String(card.dataset.id));
    const next = games.find(game => String(game.id) === String(card.dataset.id));
    if (!old || old.status !== 'LIVE' || !next) return;
    card.querySelectorAll('.team-score').forEach((score, index) => {
      if (Number(index ? old.hs : old.as) !== Number(index ? next.hs : next.as)) score.classList.add('score-changed');
    });
  });
}

let scoreboardRequest = 0;
async function loadScoreboard(quiet = false) {
  const request = ++scoreboardRequest;
  const status = document.querySelector('#feedStatus');
  if (status && !quiet) status.textContent = 'Loading live NBA data…';
  try {
    const response = await fetchApi(`/api/scoreboard?date=${isoDate(live.date)}`);
    if (!response.ok) throw new Error('Feed unavailable');
    const payload = await response.json(); if(request !== scoreboardRequest)return; live.source = 'live'; installLiveGames(payload);
    if(response.headers.get('x-courtside-cache') === 'stale'){if(status)status.textContent='Offline ? showing saved scores';return;}
    if (status) status.textContent = `${payload.season || 'NBA'} · Live feed · refreshes every 20s`;
  } catch (error) { if(request !== scoreboardRequest)return; live.source = 'demo'; if (status) status.textContent = 'Offline demo · live feed unavailable'; }
}

function summaryTabs(summary, active = 'box') {
  const game = selected;
  renderGameLeaders(summary);
  const button = (id, label) => `<button type="button" class="summary-tab ${active===id?'active':''}" data-summary-tab="${id}" aria-pressed="${active === id}">${label}</button>`;
  const tabContent = id => id === 'recap' ? renderRecap(summary) : id === 'box' ? renderBoxScore(summary.boxscore) : id === 'stats' ? renderTeamStats(summary.teamStats) : renderPlayByPlay(summary.plays);
  const content = tabContent(active);
  const lineTeams = [summary.game?.away, summary.game?.home].filter(Boolean); const periods = Math.max(4,...lineTeams.map(team=>team.lineScores?.length||0));
  const finalGame = game.status === 'FINAL';
  const awayWon = finalGame && Number(game.as) > Number(game.hs);
  const homeWon = finalGame && Number(game.hs) > Number(game.as);
  const lineScore = lineTeams.length===2 ? `<div class="table-scroll"><table class="line-score"><caption class="sr-only">Quarter by quarter scoring</caption><thead><tr><th>Team</th>${Array.from({length:periods},(_,i)=>`<th>${i<4?i+1:`OT${i-3}`}</th>`).join('')}<th>T</th></tr></thead><tbody>${lineTeams.map((team,index)=>`<tr><td>${escapeHtml(team.abbreviation)}</td>${Array.from({length:periods},(_,i)=>`<td>${team.lineScores?.[i]?.value??'—'}</td>`).join('')}<td><strong class="${index===0&&awayWon||index===1&&homeWon?'winning-score':''}">${game.status === 'UPCOMING' ? '&mdash;' : escapeHtml(team.score ?? '—')}</strong></td></tr>`).join('')}</tbody></table></div>`:'';
  const context = [game.raw?.venue, game.raw?.venueLocation, ...(game.raw?.broadcasts||[])].filter(Boolean).join(' · ');
  document.querySelector('#gameCenter').innerHTML = `<div class="panel-title"><div><h2>${escapeHtml(game.away)} at ${escapeHtml(game.home)}</h2>${context?`<p class="game-context">${escapeHtml(context)}</p>`:''}</div><span class="pill">${escapeHtml(game.detail)}</span></div><div class="game-scoreboard compact"><button class="big-team summary-team-link" data-summary-team="${escapeHtml(teams[game.away]?.id||'')}">${logo(game.away,'team-logo big-logo')}<strong>${escapeHtml(teams[game.away].name)}</strong></button><div class="score-main"><span class="${awayWon?'winning-score':''}">${game.status === 'UPCOMING' ? '&mdash;' : escapeHtml(game.as ?? '—')}</span><small>–</small><span class="${homeWon?'winning-score':''}">${game.status === 'UPCOMING' ? '&mdash;' : escapeHtml(game.hs ?? '—')}</span></div><button class="big-team summary-team-link" data-summary-team="${escapeHtml(teams[game.home]?.id||'')}">${logo(game.home,'team-logo big-logo')}<strong>${escapeHtml(teams[game.home].name)}</strong></button></div>${game.status === 'UPCOMING' ? '<p class="muted" role="status">Waiting for game to start</p>' : ''}${lineScore}<div class="tabs">${finalGame?button('recap','Game recap'):''}${button('box','Box score')}${button('stats','Team stats')}${button('plays','Play-by-play')}</div><div class="summary-content">${content}</div>`;
  const gameTabs = [...document.querySelectorAll('[data-summary-tab]')];
  const selectTab = (button, animate) => {
    const strip = button.parentElement;
    strip.classList.add('game-summary-tabs');
    strip.style.setProperty('--tab-left', `${button.offsetLeft}px`);
    strip.style.setProperty('--tab-width', `${button.offsetWidth}px`);
    if (!animate) return;
    const previous = gameTabs.findIndex(tab => tab.classList.contains('active'));
    gameTabs.forEach(tab => {
      tab.classList.toggle('active', tab === button);
      tab.setAttribute('aria-pressed', String(tab === button));
    });
    const panel = document.querySelector('#gameCenter .summary-content');
    panel.innerHTML = tabContent(button.dataset.summaryTab);
    animateArrival(panel, gameTabs.indexOf(button) > previous ? '12px' : '-12px', 235);
    bindBoxPlayers();
  };
  gameTabs.forEach(button => button.onclick = () => {
    if (!button.classList.contains('active')) selectTab(button, true);
  });
  const currentTab = gameTabs.find(button => button.classList.contains('active'));
  if (currentTab) selectTab(currentTab, false);
  document.querySelectorAll('[data-summary-team]').forEach(el=>el.onclick=()=>{if(el.dataset.summaryTeam)openTeamRoster(el.dataset.summaryTeam)});
  function bindBoxPlayers() {
    document.querySelectorAll('.box-player[data-player-id]').forEach(button => {
      button.onclick = () => openPlayerProfile(button.dataset.playerId, {
        name: button.dataset.playerName, position: button.dataset.playerPosition,
        headshot: button.dataset.playerHeadshot, jersey: button.dataset.playerJersey
      }, button.dataset.teamName);
    });
  }
  bindBoxPlayers();
}

function renderGameLeaders(summary) {
  const root = document.querySelector('#leaders');
  const categories = { PTS: 'Points', REB: 'Rebounds', AST: 'Assists' };
  const category = root.querySelector('[data-leader-category][aria-pressed=true]')?.dataset.leaderCategory || 'PTS';
  if (!root.querySelector('.leader-filters')) {
    root.innerHTML = `<div class="panel-title"><h2>Game leaders</h2></div><div class="leader-filters" role="group" aria-label="Leader statistic">${Object.entries(categories).map(([key, label]) => `<button type="button" data-leader-category="${key}" aria-pressed="${key === category}">${label}</button>`).join('')}</div><div class="leader-results" aria-live="polite"></div>`;
  }
  root.querySelectorAll('[data-leader-category]').forEach(button => {
    button.onclick = () => {
      root.querySelectorAll('[data-leader-category]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      renderGameLeaders(summary);
      animateArrival(root.querySelector('.leader-results'), '8px', 220);
    };
  });
  const players = (summary.boxscore || []).flatMap(group => group.sections.flatMap(section => {
    const statIndex = section.labels.findIndex(label => String(label).toUpperCase() === category);
    if (statIndex < 0) return [];
    return section.athletes
      .filter(player => !player.didNotPlay && String(player.stats[statIndex] ?? '').trim() !== '' && Number.isFinite(Number(player.stats[statIndex])))
      .map(player => ({ id: player.id, name: player.name, team: group.team.abbreviation, teamName: group.team.displayName, position: player.position, value: Number(player.stats[statIndex]), headshot: player.headshot }));
  })).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name)).slice(0, 3);
  root.querySelector('.leader-results').innerHTML = players.length
    ? players.map((player,index)=>`<button class="stat-row leader-row leader-button" data-leader-id="${escapeHtml(player.id||'')}" data-leader-name="${escapeHtml(player.name)}" data-leader-position="${escapeHtml(player.position)}" data-leader-headshot="${escapeHtml(player.headshot||'')}" data-leader-team="${escapeHtml(player.teamName)}"><span class="rank">${index + 1}</span>${player.headshot?`<img class="leader-photo" src="${escapeHtml(player.headshot)}" alt="">`:'<span class="player-placeholder leader-photo"></span>'}<span class="leader-copy"><strong>${escapeHtml(player.name)}</strong><small>${escapeHtml([player.team,player.position].filter(Boolean).join(' · '))}</small></span><span class="stat-value">${player.value}</span></button>`).join('')
    : '<p class="empty-state compact-empty">No box-score stats yet.</p>';
  root.querySelectorAll('[data-leader-id]').forEach(button=>button.onclick=()=>openPlayerProfile(button.dataset.leaderId,{name:button.dataset.leaderName,position:button.dataset.leaderPosition,headshot:button.dataset.leaderHeadshot},button.dataset.leaderTeam));
}

function renderBoxScore(groups) {
  if (!groups?.length) return '<div class="empty-state">The full box score will appear when stats are available.</div>';
  return groups.map(group => group.sections.map(section => `<div class="box-team"><h3>${escapeHtml(group.team.displayName)}</h3><div class="table-scroll"><table class="box-table"><thead><tr><th>Player</th>${section.labels.map(x=>`<th>${escapeHtml(x)}</th>`).join('')}</tr></thead><tbody>${section.athletes.map(player=>`<tr><td><button class="box-player" data-player-id="${escapeHtml(player.id)}" data-player-name="${escapeHtml(player.name)}" data-player-position="${escapeHtml(player.position)}" data-player-headshot="${escapeHtml(player.headshot||'')}" data-player-jersey="${escapeHtml(player.jersey||'')}" data-team-name="${escapeHtml(group.team.displayName)}"><strong>${escapeHtml(player.name)}</strong><small>${escapeHtml(player.position)}${player.starter?' · Starter':''}</small></button></td>${player.didNotPlay?`<td colspan="${section.labels.length}">DNP</td>`:player.stats.map(x=>`<td>${escapeHtml(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`).join('')).join('');
}

function renderTeamStats(groups) {
  if (groups?.length < 2) return '<div class="empty-state">Team statistics are not available yet.</div>';
  const names = [...new Set(groups.flatMap(g => g.stats.map(x => x.name)))];
  const value = (group, name) => group.stats.find(x => x.name === name)?.value ?? '-';
  return `<table class="comparison-table"><thead><tr><th>${escapeHtml(groups[0].team.abbreviation)}</th><th>Team stat</th><th>${escapeHtml(groups[1].team.abbreviation)}</th></tr></thead><tbody>${names.map(name=>{const label=groups[0].stats.find(x=>x.name===name)?.label||name;return `<tr><td>${escapeHtml(value(groups[0],name))}</td><td>${escapeHtml(label)}</td><td>${escapeHtml(value(groups[1],name))}</td></tr>`}).join('')}</tbody></table>`;
}

function renderPlayByPlay(plays) {
  if (!plays?.length) return '<div class="empty-state">Play-by-play is not available for this game.</div>';
  return `<div class="play-list full">${plays.map(play=>`<div class="play"><time>Q${play.period} ${escapeHtml(play.clock)}</time><div><strong>${escapeHtml(play.awayScore)}–${escapeHtml(play.homeScore)}</strong>${escapeHtml(play.text)}</div></div>`).join('')}</div>`;
}

let gameRequest = 0;
async function loadGame(id, quiet = false) {
  const request = ++gameRequest;
  renderScoreInjuries();
  if (live.source !== 'live') return renderGame();
  try {
    sessionStorage.setItem('courtsideScore', JSON.stringify({ today: dateValue(new Date()), date: dateValue(live.date), id }));
  } catch (_) { /* Browsing still works with storage disabled. */ }
  const root = document.querySelector('#gameCenter');
  root.setAttribute('aria-busy','true');
  if (!quiet) {
    root.innerHTML = loadingState();
    document.querySelector('#leaders').innerHTML = '';
  }
  try {
    const cached = live.summaries.get(id);
    const selectedGame = games.find(game => String(game.id) === String(id));
    const maxAge = selectedGame?.status === 'LIVE' ? 15_000 : 300_000;
    let summary = cached && Date.now() - cached.time < maxAge ? cached.data : null;
    if (!summary) { const response = await fetch(`/api/games/${id}`); if (!response.ok) throw new Error('Summary unavailable'); summary = await response.json(); live.summaries.set(id, { data: summary, time: Date.now() }); }
    if(request !== gameRequest || String(selected?.id) !== String(id))return;
    const activeTab = root.querySelector('[data-summary-tab].active')?.dataset.summaryTab || (selectedGame?.status === 'FINAL' ? 'recap' : 'box');
    const keepLineups = quiet && root.querySelector('.game-lineups')?.open;
    summaryTabs(summary, activeTab);
    if (keepLineups) root.querySelector('.game-lineups')?.setAttribute('open', '');
  } catch (error) { if(request !== gameRequest || String(selected?.id) !== String(id))return; if (!quiet || !root.querySelector('.summary-content')) root.innerHTML = '<div class="empty-state">Game details are not available yet.</div>'; }
  finally { if(request === gameRequest)root.setAttribute('aria-busy','false'); }
}

function enhanceScoreCards() {
  paintScores(document.querySelector('#scoreRibbon'), games);
  document.querySelectorAll('.score-card').forEach(card => {
    card.tabIndex = 0; card.setAttribute('role','button');
    card.setAttribute('aria-label', `${card.querySelectorAll('.team-name')[0]?.textContent || 'Away team'} versus ${card.querySelectorAll('.team-name')[1]?.textContent || 'home team'}`);
    card.onkeydown = event => { if (event.target === card && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); card.click(); } };
  });
  document.querySelectorAll('.score-team-link[data-score-team]').forEach(button=>button.onclick=event=>{event.stopPropagation();if(button.dataset.scoreTeam)openTeamRoster(button.dataset.scoreTeam)});
}

document.querySelector('#scoreGrid').addEventListener('click', event => {
  const card = event.target.closest('.score-card');
  if (!card || event.target.closest('button')) return;
  const game = games.find(item => String(item.id) === card.dataset.id);
  if (game) showScoreDetails(game);
});
enhanceScoreCards();
function stepScoreDate(step) {
  const next = new Date(live.date);
  next.setDate(next.getDate() + step);
  return selectScoreDate(dateValue(next));
}
document.querySelector('#prevDay').onclick = () => stepScoreDate(-1);
document.querySelector('#nextDay').onclick = () => stepScoreDate(1);
function bindHeaderPopover(trigger, panel, align, onOpen) {
  const position = () => {
    if (!panel.open) return;
    const anchor = trigger.getBoundingClientRect();
    const left = align === 'below' ? anchor.right - panel.offsetWidth : anchor.left;
    panel.style.left = `${Math.max(12, Math.min(left, window.innerWidth - panel.offsetWidth - 12))}px`;
    panel.style.top = `${align === 'below' ? anchor.bottom + 8 : anchor.top}px`;
  };
  const close = () => {
    panel.close();
    trigger.focus({ preventScroll: true });
  };
  trigger.onclick = () => {
    if (panel.open) return close();
    document.querySelectorAll('.header-popover[open]').forEach(other => other.close());
    panel.style.top = `${trigger.getBoundingClientRect().top}px`;
    panel.show();
    trigger.setAttribute('aria-expanded', 'true');
    position();
    onOpen();
  };
  panel.addEventListener('close', () => trigger.setAttribute('aria-expanded', 'false'));
  document.addEventListener('pointerdown', event => {
    if (panel.open && !panel.contains(event.target) && !trigger.contains(event.target)) panel.close();
  });
  document.addEventListener('keydown', event => {
    if (panel.open && event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  });
  window.addEventListener('resize', position);
  return close;
}

const calendarDays = document.querySelector('#calendarDays');
const calendarMonth = document.querySelector('#calendarMonth');
let calendarCursor;
function renderScoreCalendar(focusDay = false) {
  const year = calendarCursor.getFullYear(), month = calendarCursor.getMonth();
  const first = new Date(year, month, 1, 12);
  const today = dateValue(new Date());
  const selectedDate = dateValue(live.date);
  calendarMonth.textContent = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  calendarDays.innerHTML = weekdays.map(day => `<span>${day}</span>`).join('')
    + '<span></span>'.repeat(first.getDay())
    + Array.from({ length: new Date(year, month + 1, 0, 12).getDate() }, (_, index) => {
      const date = new Date(year, month, index + 1, 12);
      const value = dateValue(date);
      return `<button type="button" data-calendar-day="${value}" tabindex="${index + 1 === calendarCursor.getDate() ? 0 : -1}" aria-label="${date.toLocaleDateString('en-US', { dateStyle: 'full' })}" aria-pressed="${value === selectedDate}"${value === today ? ' aria-current="date"' : ''}>${index + 1}</button>`;
    }).join('');
  if (focusDay) calendarDays.querySelector('[tabindex="0"]').focus();
}

const closeScoreCalendar = bindHeaderPopover(document.querySelector('#calendarButton'), document.querySelector('#calendarDate'), 'below', () => {
  calendarCursor = new Date(live.date);
  renderScoreCalendar(true);
});
function changeCalendarMonth(step) {
  calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + step, 1, 12);
  renderScoreCalendar();
}
document.querySelector('#previousMonth').onclick = () => changeCalendarMonth(-1);
document.querySelector('#nextMonth').onclick = () => changeCalendarMonth(1);
document.querySelector('#calendarToday').onclick = () => {
  closeScoreCalendar();
  selectScoreDate(dateValue(new Date()));
};
calendarDays.onclick = event => {
  const date = event.target.closest('[data-calendar-day]')?.dataset.calendarDay;
  if (!date) return;
  closeScoreCalendar();
  selectScoreDate(date);
};
calendarDays.onkeydown = event => {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
  if (!step || !event.target.matches('[data-calendar-day]')) return;
  event.preventDefault();
  calendarCursor.setDate(calendarCursor.getDate() + step);
  renderScoreCalendar(true);
};
document.querySelector('#liveHome').onclick = () => {
  activateView('scores');
  return selectScoreDate(dateValue(new Date()));
};
function restoreScoreboard() {
  try {
    const last = JSON.parse(sessionStorage.getItem('courtsideScore'));
    if (last?.today === dateValue(new Date()) && /^\d{4}-\d{2}-\d{2}$/.test(last.date) &&
        dateValue(new Date(last.date + 'T12:00:00')) === last.date && /^\d+$/.test(last.id)) {
      live.restoreId = last.id;
      return selectScoreDate(last.date);
    }
  } catch (_) { /* Start on today's games if session storage is unavailable. */ }
  return loadScoreboard();
}
restoreScoreboard();
live.timer = setInterval(() => {
  if (!document.hidden && document.querySelector('#homeView').classList.contains('active-view')) loadHomeSummary();
  else loadScoreboard(true);
}, 20_000);

function browseSchedule(start, resetRange) {
  document.querySelector('#scheduleStart').value = dateValue(start);
  if (resetRange) {
    document.querySelector('#scheduleRange').value = '7';
    document.querySelector('#scheduleStatus').value = 'all';
    document.querySelector('#scheduleTeam').value = 'all';
  }
  if (!document.querySelector('#scheduleView').classList.contains('active-view')) activateView('scheduleView');
  window.scrollTo({top:0,behavior:'instant'});
  loadScheduleHub();
}
document.querySelectorAll('[data-game-days]').forEach(button => button.onclick = () => {
  const today = new Date();
  const offset = Number(button.dataset.gameDays);
  if (!offset) {
    activateView('scores');
    window.scrollTo({top:0,behavior:'instant'});
    return selectScoreDate(dateValue(today));
  }
  today.setDate(today.getDate() + offset);
  browseSchedule(today, true);
});
document.querySelectorAll('[data-schedule-page]').forEach(button => button.onclick = () => {
  const start = new Date(scheduleHub.query.start + 'T12:00:00');
  start.setDate(start.getDate() + Number(button.dataset.schedulePage) * Number(scheduleHub.query.days));
  browseSchedule(start, false);
});
document.querySelector('#scheduleStart').onchange=loadScheduleHub;
document.querySelector('#scheduleRange').onchange=loadScheduleHub;
document.querySelector('#scheduleTeam').onchange=event=>{scheduleHub.query.team=event.target.value;renderScheduleHub()};
document.querySelector('#scheduleStatus').onchange=event=>{scheduleHub.query.status=event.target.value;renderScheduleHub()};

const liveStandings = { data: null, updatedAt:null };
function currentSeasonEndYear() { const now = new Date(); return now.getMonth() >= 8 ? now.getFullYear() + 1 : now.getFullYear(); }
setInterval(() => {
  if (!document.hidden && document.querySelector('#futures').classList.contains('active-view')) loadAwardLadders();
}, 60_000);

function standingColumn(label, definition) {
  return `<th scope="col">${definition ? `<abbr title="${definition}" aria-label="${definition}">${label}</abbr>` : label}</th>`;
}

document.querySelector('#standingsDetails').onclick = event => {
  const full = document.querySelector('#standingsTable').classList.toggle('full-stats');
  event.currentTarget.setAttribute('aria-pressed', String(full));
  event.currentTarget.textContent = full ? 'Compact stats' : 'Full stats';
};

function renderLiveStandings() {
  const conferences = ['west', 'east'].map(id => liveStandings.data?.conferences.find(item => item.id === id))
    .filter(conference => conference?.teams.length);
  const root = document.querySelector('#standingsTable');
  if (!conferences.length) { root.innerHTML = '<div class="empty-state">Standings are not available for this season.</div>'; return; }
  document.querySelector('#standingsSeason').textContent = `${liveStandings.data.season || currentSeasonEndYear()} SEASON · LIVE DATA`;
  root.innerHTML = conferences.map(conference => `<section class="conference-table">
    <h2>${conference.id === 'west' ? 'Western' : 'Eastern'} Conference</h2>
    <div class="table-scroll"><table class="standings-table live-standings"><thead><tr>${standingColumn('#', 'Seed in the conference')}${standingColumn('Team', 'NBA team')}${standingColumn('W')}${standingColumn('L')}${standingColumn('PCT', 'Winning percentage: wins divided by games played')}${standingColumn('GB', 'Games behind the conference leader')}${standingColumn('HOME')}${standingColumn('AWAY')}${standingColumn('CONF', 'Win–loss record against teams in the same conference')}${standingColumn('L10', 'Win–loss record over the last 10 games')}${standingColumn('STRK', 'Current streak of consecutive wins or losses')}${standingColumn('DIFF', 'Average points scored minus points allowed per game')}</tr></thead><tbody>${conference.teams.map(team => `<tr class="standing-team" data-standing-team="${escapeHtml(team.id)}" tabindex="0"><td><span class="seed ${team.seed<=6?'playoff':team.seed<=10?'playin':''}">${team.seed}</span></td><td>${team.logo?`<img class="team-mark" src="${escapeHtml(team.logo)}" alt="">`:''}<b>${escapeHtml(team.displayName)}</b></td><td>${team.wins}</td><td>${team.losses}</td><td>${escapeHtml(team.pct)}</td><td>${escapeHtml(team.gb)}</td><td>${escapeHtml(team.home)}</td><td>${escapeHtml(team.away)}</td><td>${escapeHtml(team.conference)}</td><td>${escapeHtml(team.lastTen)}</td><td>${escapeHtml(team.streak)}</td><td>${escapeHtml(team.differential)}</td></tr>`).join('')}</tbody></table></div><div class="standings-key"><span><i class="key-playoff"></i> Playoff seed</span><span><i class="key-playin"></i> Play-in position</span></div></section>`).join('');
  root.querySelectorAll('[data-standing-team]').forEach(row=>{const open=()=>openTeamRoster(row.dataset.standingTeam);row.onclick=open;row.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open()}}});
}

function syncFinanceTeam(abbreviation) {
  const picker=document.querySelector('#contractTeam');
  if (!abbreviation || !picker) return;
  // ESPN uses SA for the Spurs, while the contract feed uses SAS.
  const match = [...picker.options].find(option => teamCode(option.value) === teamCode(abbreviation));
  picker.value = match?.value || '';
  loadTeamContracts(picker.value, document.querySelector('#contractSeason').value);
}

function syncRosterTeam(abbreviation, load=true) {
  const picker=document.querySelector('#teamPicker');
  const option=[...picker.options].find(item=>teamCode(item.dataset.abbreviation)===teamCode(abbreviation));
  if (!option) return;
  picker.value=option.value;
  if (load) loadRoster(option.value);
}

function openTeamRoster(teamId) {
  const picker = document.querySelector('#teamPicker');
  const option = [...picker.options].find(item => item.value === String(teamId));
  if (option) {
    picker.value = option.value;
    syncFinanceTeam(option.dataset.abbreviation);
  }
  activateView('teamsView');
  return loadRoster(teamId);
}

async function loadStandings() {
  const root = document.querySelector('#standingsTable'); root.innerHTML = loadingState('table');
  try {
    const response = await fetchApi(`/api/standings?season=${currentSeasonEndYear()}`);
    if (!response.ok) throw new Error('Standings unavailable');
    liveStandings.data = await response.json(); liveStandings.updatedAt = new Date().toISOString(); renderLiveStandings(); if(bracketState.mode==='custom')renderPredict();
  } catch (error) { root.innerHTML = errorState('Standings are temporarily unavailable','standings'); }
}

loadStandings();

async function loadTeams() {
  const picker = document.querySelector('#teamPicker');
  document.querySelector('#rosterView').innerHTML=loadingState('table');
  try {
    const response = await fetchApi('/api/teams'); if (!response.ok) throw new Error('Teams unavailable');
    const payload = await response.json();
    picker.innerHTML = payload.teams.map(team => `<option value="${team.id}" data-abbreviation="${escapeHtml(team.abbreviation)}">${escapeHtml(team.displayName)}</option>`).join('');
    populateFavoriteTeams(payload.teams);
    for (const select of [picker, document.querySelector('#favoriteTeam')]) {
      for (const option of select.options) {
        const team = payload.teams.find(item => String(item.id) === option.value);
        if (team && /^[a-z]{2,4}$/i.test(team.abbreviation)) {
          option.style.setProperty('--team-mark', `url("${teamLogoPath(team.abbreviation)}")`);
        }
      }
    }
    picker.onchange = () => { syncFinanceTeam(picker.selectedOptions[0]?.dataset.abbreviation); loadRoster(picker.value); };
    if (selectedRosterId) {
      picker.value = selectedRosterId;
      syncFinanceTeam(picker.selectedOptions[0]?.dataset.abbreviation);
    } else if (payload.teams[0]) picker.onchange();
  } catch (error) { document.querySelector('#rosterView').innerHTML = errorState('Team directory is temporarily unavailable','teams'); }
}

const rosterState = { roster: null, query: '', position: 'all', mode: 'players', sort: '' };
const playerColumns = { position: 'Pos', age: 'Age', weight: 'Weight', status: 'Status' };
const playerSortLabels = { position: 'position', age: 'age', weight: 'weight', status: 'status' };

function sortNumber(value) {
  if (value == null || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function weightInPounds(value) {
  const match = String(value ?? '').trim().match(/^(\d+(?:\.\d+)?)\s*(lbs?|pounds?|kg)?$/i);
  if (!match) return null;
  return Number(match[1]) * (match[2]?.toLowerCase() === 'kg' ? 2.20462 : 1);
}

function rosterStatus(player) {
  return player.injuries[0]?.status || player.status;
}

function playerSortValue(player, key, status) {
  if (key === 'age') return sortNumber(player.age);
  if (key === 'weight') return weightInPounds(player.weight);
  if (key === 'status') return status(player);
  if (key === 'position') return player.position;
  return sortNumber(player.stats?.[key]);
}

function comparePlayers(a, b, key, direction, status) {
  const first = playerSortValue(a, key, status);
  const second = playerSortValue(b, key, status);
  const missing = value => value == null || ['','-','—'].includes(value);
  if (missing(first) || missing(second)) {
    return Number(missing(first)) - Number(missing(second)) || a.name.localeCompare(b.name);
  }
  const result = typeof first === 'number' ? first - second : String(first).localeCompare(String(second));
  return (direction === 'asc' ? result : -result) || a.name.localeCompare(b.name);
}

function playerSortHeader(attribute, key, label, selection) {
  const [column, direction] = selection.split('-');
  const order = column === key ? direction : '';
  return `<th scope="col"${order ? ` aria-sort="${order === 'asc' ? 'ascending' : 'descending'}"` : ''}><button type="button" ${attribute}="${key}" aria-label="Sort by ${playerSortLabels[key] || label}">${label}${order ? (order === 'asc' ? ' ↑' : ' ↓') : ''}</button></th>`;
}

function nextPlayerSort(key, selection) {
  const initial = key === 'position' || key === 'status' ? 'asc' : 'desc';
  const [column, direction] = selection.split('-');
  return `${key}-${column === key ? (direction === 'asc' ? 'desc' : 'asc') : initial}`;
}
let currentProfileCandidate = null;
function renderRosterData() {
  const roster = rosterState.roster; const root = document.querySelector('#rosterView');
  if (!roster) return;
  const query = rosterState.query.toLowerCase();
  document.querySelectorAll('#rosterMode button').forEach(button=>button.classList.toggle('active',button.dataset.rosterMode===rosterState.mode));
  const players = roster.players.filter(player => (!query || player.name.toLowerCase().includes(query)) && (rosterState.position === 'all' || player.position === rosterState.position));
  const [key, direction] = rosterState.sort.split('-');
  if (key) players.sort((a, b) => comparePlayers(a, b, key, direction, rosterStatus));
  const positions = [...new Set(roster.players.map(player=>player.position).filter(Boolean))].sort();
  root.innerHTML = `<div class="roster-tools"><label><span>Search roster</span><input id="rosterSearch" type="search" value="${escapeHtml(rosterState.query)}" placeholder="Player name"></label><label><span>Position</span><select id="rosterPosition"><option value="all">All positions</option>${positions.map(position=>`<option value="${escapeHtml(position)}" ${rosterState.position===position?'selected':''}>${escapeHtml(position)}</option>`).join('')}</select></label></div><div class="table-scroll"><table class="roster-table"><caption class="sr-only">${escapeHtml(roster.team.displayName)} current roster</caption><thead><tr><th>Player</th><th>#</th>${playerSortHeader('data-roster-sort', 'position', 'Pos', rosterState.sort)}${playerSortHeader('data-roster-sort', 'age', 'Age', rosterState.sort)}<th>Height</th>${playerSortHeader('data-roster-sort', 'weight', 'Weight', rosterState.sort)}<th>Experience</th><th>College</th>${playerSortHeader('data-roster-sort', 'status', 'Status', rosterState.sort)}</tr></thead><tbody>${players.map(player=>`<tr class="profile-row" data-player-id="${player.id}" tabindex="0"><td><div class="player-cell">${player.headshot?`<img src="${escapeHtml(player.headshot)}" alt="">`:'<span class="player-placeholder"></span>'}<strong>${escapeHtml(player.name)}</strong></div></td><td>${escapeHtml(player.jersey)}</td><td>${escapeHtml(player.position)}</td><td>${escapeHtml(player.age)}</td><td>${escapeHtml(player.height)}</td><td>${escapeHtml(player.weight)}</td><td>${player.experience===0?'R':escapeHtml(player.experience)}</td><td>${escapeHtml(player.college)}</td><td><span class="availability ${player.injuries.length?'limited':'active'}">${escapeHtml(rosterStatus(player))}</span></td></tr>`).join('')}</tbody></table></div>${players.length?'':'<div class="empty-state">No roster players match this filter.</div>'}`;
  const coachList = root.querySelector('.coach-list'); if (coachList) coachList.remove();
  const rosterTools = root.querySelector('.roster-tools'); const playerTable = rosterTools?.nextElementSibling;
  const coaching = document.createElement('section');
  coaching.className = 'coaching-roster';
  const cards = roster.coaches.map(coach => {
    const record = coach.record;
    const details = record?.years ? `${record.years} NBA head coaching season${record.years === 1 ? '' : 's'} · ${record.wins}–${record.losses}${record.titles ? ' · ' + record.titles + '× champion' : ''}` : '';
    return `<article class="coach-profile">
      <span class="coach-avatar" aria-hidden="true">${escapeHtml(initials(coach.name))}
        ${coach.headshot ? `<img loading="lazy" src="${escapeHtml(coach.headshot)}" alt="">` : ''}
      </span>
      <div><strong>${escapeHtml(coach.name)}</strong><span>${escapeHtml(coach.role || 'Coach')}</span>
        ${details ? `<small>${escapeHtml(details)}</small>` : ''}
      </div></article>`;
  }).join('');
  coaching.addEventListener('error', event => {
    if (event.target.matches('.coach-avatar img')) event.target.remove();
  }, true);
  coaching.innerHTML = `<div class="coaching-heading"><h3>Coaching staff</h3></div>
    ${roster.coachesPending ? loadingState() : `<div class="coaching-grid">${cards || '<p>Coaching staff information is unavailable.</p>'}</div>`}`;
  root.append(coaching);
  const showCoaches=rosterState.mode==='coaches'; if(rosterTools)rosterTools.hidden=showCoaches;if(playerTable)playerTable.hidden=showCoaches;coaching.hidden=!showCoaches;
  const search = document.querySelector('#rosterSearch'); const position = document.querySelector('#rosterPosition');
  search.oninput = () => { rosterState.query = search.value; renderRosterData(); const next=document.querySelector('#rosterSearch'); next.focus(); next.setSelectionRange(next.value.length,next.value.length); };
  position.onchange = () => { rosterState.position = position.value; renderRosterData(); };
  root.querySelectorAll('[data-roster-sort]').forEach(button => {
    button.onclick = () => {
      const column = button.dataset.rosterSort;
      const tableScroll = root.querySelector('.table-scroll').scrollLeft;
      rosterState.sort = nextPlayerSort(column, rosterState.sort);
      renderRosterData();
      root.querySelector('.table-scroll').scrollLeft = tableScroll;
      root.querySelector(`[data-roster-sort="${column}"]`).focus({ preventScroll: true });
    };
  });
  root.querySelectorAll('[data-player-id]').forEach(row => { const open=()=>openPlayerProfile(row.dataset.playerId); row.onclick=open; row.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open()}}; });
}

function playerProfileHeader(player, teamName) {
  const bio = [player.position, player.height, player.weight, player.birthplace, player.college, player.draft && 'Draft ' + player.draft, player.age && player.age !== '-' ? `Age ${player.age}` : ''].filter(value => value && value !== '-').join(' · ');
  const portrait = player.headshot ? `<img src="${escapeHtml(player.headshot)}" alt="${escapeHtml(player.name)} headshot">` : `<span class="profile-placeholder" aria-hidden="true">${escapeHtml(player.name?.split(' ').map(part=>part[0]).slice(0,2).join('')||'NBA')}</span>`;
  const label = teamName.trim().toLowerCase();
  const directoryTeam = hubState.teams.find(team => team.displayName?.toLowerCase() === label || team.abbreviation?.toLowerCase() === label);
  const scoreTeam = Object.entries(teams).find(([code, team]) => code.toLowerCase() === label || `${team.city} ${team.name}`.toLowerCase() === label);
  const rosterTeam = rosterState.roster?.team;
  const abbreviation = directoryTeam?.abbreviation || scoreTeam?.[0]
    || (rosterTeam?.displayName?.toLowerCase() === label ? rosterTeam.abbreviation : null);
  const color = directoryTeam?.color || scoreTeam?.[1].color || rosterTeam?.color;
  const accent = /^#[a-f0-9]{6}$/i.test(color) ? color : 'var(--red)';
  const watermark = abbreviation ? `<img class="player-team-watermark" src="${escapeHtml(teamLogoPath(abbreviation))}" alt="">` : '';
  return `<div style="--club:${accent}" class="player-profile-head${watermark ? ' has-team-watermark' : ''}">${watermark}${/^\d+$/.test(player.jersey) ? '<span class="jersey-shadow" aria-hidden="true">' + escapeHtml(player.jersey) + '</span>' : ''}${portrait}<div><p class="eyebrow">${escapeHtml(teamName)}${/^\d+$/.test(player.jersey)?` · #${escapeHtml(player.jersey)}`:''}</p><h2 id="playerDialogTitle">${escapeHtml(player.name)}</h2>${bio?`<p>${escapeHtml(bio)}</p>`:''}<button class="secondary-action add-comparison" data-compare-player="${escapeHtml(player.id||'')}">Add to comparison</button></div></div>`;
}

function profileFallbackStats(player) {
  const stats = player?.stats;
  if (!stats) return '<div class="empty-state compact-empty">Season statistics are not currently available.</div>';
  const values = [
    ['PTS', Number(stats.ppg || 0).toFixed(1)],
    ['REB', Number(stats.rpg || 0).toFixed(1)],
    ['AST', Number(stats.apg || 0).toFixed(1)]
  ];
  return `<div class="profile-stats">${values.map(([label, value]) => `<div><strong>${escapeHtml(value)}</strong><small>${label}</small></div>`).join('')}</div><div class="profile-section"><h3>NBA season history</h3><p>Season history is unavailable. The averages above come from the free-agent tracker.</p></div>`;
}

function renderProfileHistory(history) {
  const latest = history[history.length - 1];
  if (!latest) return '';
  const summaryLabels = ['PTS', 'REB', 'AST', 'FG%'];
  const rowLabels = ['GP', 'MIN', 'PTS', 'REB', 'AST', 'FG%', '3P%', 'FT%', 'STL', 'BLK'];
  return `<div class="profile-stats">${summaryLabels.map(label => `<div><strong>${escapeHtml(latest.values[label] ?? '—')}</strong><small>${label}</small></div>`).join('')}</div><div class="profile-section"><h3>NBA season history</h3><div class="table-scroll"><table class="career-table"><thead><tr><th>Season</th><th>Team</th>${rowLabels.map(label => `<th>${label}</th>`).join('')}</tr></thead><tbody>${history.map(row => `<tr><td><strong>${escapeHtml(row.season)}</strong></td><td>${escapeHtml(row.team)}</td>${rowLabels.map(label => `<td>${escapeHtml(row.values[label] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
}

function renderAwards(awards = []) {
  if (!awards.length) return '';
  return `<div class="profile-section"><h3>Career accolades</h3><div class="accolade-grid">${awards.map(award => `<article><strong>${escapeHtml(award.count)} ${escapeHtml(award.name)}</strong><small>${escapeHtml((award.seasons || []).join(' · '))}</small></article>`).join('')}</div></div>`;
}

function freeAgentTables(career, player, profile) {
  const rows = career?.history || [];
  const deals = career?.contracts || [];
  const labels = ['PTS','REB','AST','GP','MIN','STL','BLK','FG%','3P%','FT%'];
  const seasons = rows.length ? `
    <section class="profile-section free-career">
      <h3>NBA season history</h3>
      <p>Regular season averages per game. A dash means the figure was unavailable.</p>
      <div class="table-scroll"><table class="career-table">
        <thead><tr><th>Season</th><th>Team</th><th>Salary</th>${labels.map(label => `<th>${label}</th>`).join('')}</tr></thead>
        <tbody>${[...rows].sort((a,b) => b.season.localeCompare(a.season)).map(row => `
          <tr><td>${escapeHtml(row.season)}</td><td>${escapeHtml(row.team)}</td>
          <td class="salary">${escapeHtml(row.salary || '—')}</td>
          ${labels.map(label => `<td>${escapeHtml(row.values[label] ?? '—')}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div>
      <p><a href="${escapeHtml(career.source)}" target="_blank" rel="noopener noreferrer">Season data ↗</a> · Salary is shown for the reporting team.</p>
    </section>` : profile?.history?.length ? renderProfileHistory(profile.history) : profileFallbackStats(player);
  const contracts = deals.length ? `
    <div class="table-scroll"><table class="career-table deals">
      <thead><tr><th>Signed</th><th>Team at signing</th><th>Years</th><th>Deal value</th></tr></thead>
      <tbody>${deals.map(deal => `<tr><td>${escapeHtml(deal.date)}</td><td>${escapeHtml(deal.team)}</td>
        <td>${escapeHtml(deal.years)}</td><td class="salary">${escapeHtml(deal.total)}</td></tr>`).join('')}</tbody>
    </table></div>
    <p><a href="${escapeHtml(career.contractSource)}" target="_blank" rel="noopener noreferrer">SalarySwish ↗</a> lists reported deals at signing. Options and later changes can affect actual pay.</p>`
    : '<p>Verified contract terms are unavailable for this player.</p>';
  return seasons + `<section class="profile-section free-career"><h3>Contracts</h3>${contracts}</section>`;
}

let profileRequest = 0;
async function openPlayerProfile(id, playerOverride = null, teamOverride = '') {
  const player = playerOverride || rosterState.roster?.players.find(item => String(item.id) === String(id)); if (!player || !id) return;
  const teamName = teamOverride || rosterState.roster?.team?.displayName || 'NBA'; currentProfileCandidate={...player,id,teamName};
  const dialog = document.querySelector('#playerDialog'); const root = document.querySelector('#playerProfile');
  const header = playerProfileHeader(player, teamName);
  const request = ++profileRequest;
  root.innerHTML = header + loadingState(); dialog.showModal();
  if (player.idProvider === 'nba') {
    const read = async url => {
      try { return await (await fetchApi(url)).json(); } catch { return null; }
    };
    const [career, profile] = await Promise.all([
      read(`/api/free-agents/${id}/history?name=${encodeURIComponent(player.name)}`),
      player.espnId ? read(`/api/players/${player.espnId}`) : null
    ]);
    if (request !== profileRequest) return;
    currentProfileCandidate = {...player,id,teamName,profile,latest:profile?.history?.at(-1)};
    root.innerHTML = header + freeAgentTables(career, player, profile) + pointsChart(profile?.recentPoints,profile?.nextGame)
      + (profile && typeof CourtsideFantasyAnalysis !== 'undefined' ? fantasyProductionMarkup(profile) : '')
      + renderAwards(profile?.awards);
    if (player.espnId && dialog.open) rememberPlayer(root, currentProfileCandidate);
    return;
  }
  try {
    const url = `/api/players/${player.espnId || id}`;
    const response = globalThis.courtsideDemoResponse?.(url) ?? await fetchApi(url); if (!response.ok) throw new Error('Profile unavailable'); const profile=await response.json();
    if (request !== profileRequest) return;
    const history = profile.history || []; const latest = history[history.length-1]; const detailedPlayer={...player,position:profile.positions||player.position}; const detailedHeader=playerProfileHeader(detailedPlayer,teamName); currentProfileCandidate={...detailedPlayer,id,teamName,profile,latest};
    root.innerHTML = `${detailedHeader}${pointsChart(profile.recentPoints,profile.nextGame)}${typeof CourtsideFantasyAnalysis !== 'undefined' ? fantasyProductionMarkup(profile) : ''}${history.length ? renderProfileHistory(history) : profileFallbackStats(player)}${renderAwards(profile.awards)}`;
  } catch(error) { if (request === profileRequest) root.innerHTML = `${header}${profileFallbackStats(player)}`; }
  if (request === profileRequest && dialog.open) rememberPlayer(root, currentProfileCandidate);
}

document.querySelector('#closePlayerDialog').onclick=()=>document.querySelector('#playerDialog').close();
document.querySelector('#playerDialog').onclick=event=>{if(event.target===event.currentTarget)event.currentTarget.close()};

let rosterRequest = 0;
let selectedRosterId;
async function loadRoster(teamId) {
  selectedRosterId = String(teamId);
  const request = ++rosterRequest;
  const root = document.querySelector('#rosterView');
  const team = hubState.teams.find(item => String(item.id) === String(teamId));
  if (team) document.querySelector('#teamHero').innerHTML = `<h1>${escapeHtml(team.displayName)}</h1>`;
  document.querySelector('#teamDashboard').replaceChildren();
  rosterState.roster = null;
  root.innerHTML = loadingState('table');
  try {
    const response = await fetchApi(`/api/teams/${teamId}/roster?coaches=0`);
    if (!response.ok) throw new Error('Roster unavailable');
    const roster = await response.json();
    if (request !== rosterRequest) return;
    rosterState.roster = roster;
    rosterState.query = '';
    rosterState.position = 'all';
    const standing = liveStandings.data?.conferences.flatMap(group => group.teams).find(entry => String(entry.id) === String(teamId));
    renderTeamHero(roster, standing, { teams: scoreInjuryReport || [] });
    renderRosterData();
    renderTeamDashboard(roster);
    if (rosterState.mode === 'coaches') loadCoachingStaff(roster);
  } catch (error) {
    if (request === rosterRequest) root.innerHTML = errorState('This roster is temporarily unavailable','roster');
  }
}

async function loadCoachingStaff(roster) {
  if (!roster || roster.coachesLoaded || roster.coachesPending) return;
  roster.coachesPending = true;
  renderRosterData();
  try {
    const response = await fetchApi(`/api/teams/${roster.team.id}/roster`);
    if (!response.ok) throw new Error('Coaches unavailable');
    const staff = (await response.json()).coaches;
    if (staff?.length) roster.coaches = staff;
    roster.coachesLoaded = true;
  } catch (_) {
    // The primary roster can still have coaching information from ESPN.
  } finally {
    roster.coachesPending = false;
    if (rosterState.roster === roster && rosterState.mode === 'coaches') renderRosterData();
  }
}
document.querySelectorAll('#rosterMode button').forEach(button => button.onclick = () => {
  rosterState.mode = button.dataset.rosterMode;
  renderRosterData();
  if (rosterState.mode === 'coaches') loadCoachingStaff(rosterState.roster);
});

async function loadInjuries() {
  const root = document.querySelector('#injuryReport');
  root.innerHTML=loadingState('cards');
  try {
    const response = await fetchApi('/api/injuries'); if (!response.ok) throw new Error('Injuries unavailable');
    const payload = await response.json();
    scoreInjuryReport = payload.teams;
    renderScoreInjuries();
    const search = document.querySelector('#injurySearch');
    search.oninput = () => renderInjuries(root, payload.teams, search.value);
    search.oninput();
  } catch (error) { root.innerHTML = errorState('Injury reports unavailable', 'injuries'); }
}

function renderInjuries(root, reports, query) {
  const term = query.trim().toLowerCase();
  const west = new Set('DAL DEN GSW HOU LAC LAL MEM MIN NOP OKC PHX POR SAC SAS UTA'.split(' '));
  const groups = { Western: [], Eastern: [], Other: [] };
  for (const team of reports) {
    const match = `${team.displayName} ${team.abbreviation}`.toLowerCase().includes(term);
    const injuries = team.injuries.filter(item => match || item.player?.toLowerCase().includes(term));
    if (!injuries.length) continue;
    const code = team.abbreviation && teamCode(team.abbreviation);
    const group = !code ? 'Other' : west.has(code) ? 'Western' : 'Eastern';
    groups[group].push({ ...team, injuries });
  }
  root.innerHTML = Object.entries(groups).filter(([, teams]) => teams.length).map(([name, teams]) =>
    `<h2 class="injury-conference">${name === 'Other' ? 'Other teams' : name + ' Conference'}</h2>` + teams.map(team => {
      const teamMark = team.abbreviation
        ? logo(team.abbreviation, 'injury-team-logo')
        : team.logo ? `<img class="injury-team-logo" src="${escapeHtml(team.logo)}" alt="${escapeHtml(team.displayName)} logo">` : '<span class="injury-team-logo team-logo-placeholder" aria-hidden="true">NBA</span>';
      const injuries = team.injuries.map(item => {
        const detail = escapeHtml(item.shortComment || item.detail || 'No additional details provided.');
        const expected = escapeHtml(item.returnDate || 'Not listed');
        const profile = item.athleteId ? `<button type="button" class="team-summary-link" data-injury-player="${escapeHtml(item.athleteId)}" data-player-name="${escapeHtml(item.player)}" data-player-position="${escapeHtml(item.position)}" data-player-headshot="${escapeHtml(item.headshot || '')}" data-team-name="${escapeHtml(team.displayName)}">Player profile <span aria-hidden="true">→</span></button>` : '';
        return `<details class="injury-entry">
          <summary class="injury-player-row">
            ${item.headshot ? `<img src="${escapeHtml(item.headshot)}" alt="">` : '<span class="player-placeholder"></span>'}
            <span class="injury-main"><strong>${escapeHtml(item.player)}</strong><small>${escapeHtml(item.position)}</small></span>
            <span class="availability limited" data-status="${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>
          </summary>
          <div class="injury-detail"><p>${detail}</p><dl><div><dt>Expected return</dt><dd class="${item.returnDate ? 'return-date' : ''}">${expected}</dd></div></dl>${profile}</div>
        </details>`;
      }).join('');
      return `<section class="panel injury-team" data-injury-team="${escapeHtml(team.abbreviation || '')}" tabindex="-1"><div class="injury-team-header">${teamMark}<h2>${escapeHtml(team.displayName)}</h2></div>${injuries}</section>`;
    }).join('')).join('') || '<div class="panel empty-state">No injuries found.</div>';
    root.querySelectorAll('[data-injury-player]').forEach(button => button.onclick = () => openPlayerProfile(button.dataset.injuryPlayer, { name: button.dataset.playerName, position: button.dataset.playerPosition, headshot: button.dataset.playerHeadshot }, button.dataset.teamName));

}

loadTeams(); loadInjuries();

const transactionState = { data: [], team: 'all', type: 'all', contract: 'all', query: '', visible: 100, loading: false };
const moveTeams = item => item.teams || [item.team];
const isOfficialMove = item => item.verification?.status === 'official'
  || (item.verification?.status === 'confirmed' && /^NBA (trade|free-agent) tracker$/.test(item.verification.source)
    && /^https:\/\/(www\.)?nba\.com\//i.test(item.url));
const contractNote = type => ['Exhibit 9','Exhibit 10','Training camp','Non-guaranteed'].includes(type) ? 'Camp / non-guaranteed deal · regular-season roster spot not assured' : type === 'Two-way' ? 'Two-way contract · distinct from a standard NBA roster contract' : type === '10-day' ? 'Short-term 10-day contract' : '';
function renderTransactions() {
  const filtered = transactionState.data.filter(item => (transactionState.team === 'all' || moveTeams(item).some(team => String(team.id) === transactionState.team)) && (transactionState.type === 'all' || item.type === transactionState.type) && (transactionState.contract === 'all' || item.contractType === transactionState.contract) && `${item.description} ${item.player?.name || ''} ${item.team.displayName}`.toLowerCase().includes(transactionState.query));
  const shown = filtered.slice(0, transactionState.visible);
  document.querySelector('#transactionList').innerHTML = filtered.length ? `<p class="muted">Showing ${shown.length} of ${filtered.length} matching updates</p><div class="transaction-list">${shown.map(item=>`<article class="transaction-item">${item.player?.headshot?`<img class="transaction-player-photo" src="${escapeHtml(item.player.headshot)}" alt="${escapeHtml(item.player.name)}">`:item.team.logo?`<img src="${escapeHtml(item.team.logo)}" alt="">`:''}<div><div class="transaction-meta"><span class="move-type">${escapeHtml(item.type)}</span>${item.contractType ? `<span class="move-type">${escapeHtml(item.contractType)}</span>` : ''}<time>${item.date?`${item.dateLabel?`${escapeHtml(item.dateLabel)} `:''}${new Date(item.date).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',...(item.dateOnly?{timeZone:'UTC'}:{})})}`:'Date unavailable'}</time></div><div class="move-team">${item.team.abbreviation && item.team.abbreviation !== 'NBA' ? logo(item.team.abbreviation, 'move-team-logo') : ''}<strong>${escapeHtml(moveTeams(item).map(team => team.displayName).join(' ↔ '))}</strong></div><p>${escapeHtml(item.description)}</p>${contractNote(item.contractType)?`<p class="muted">${escapeHtml(contractNote(item.contractType))}</p>`:''}${item.contract?`<div class="move-contract"><strong>${item.contract.years} year${item.contract.years===1?'':'s'} · ${money(item.contract.value)}</strong>${item.contract.details?`<span>${escapeHtml(item.contract.details)}</span>`:''}</div>`:''}${item.verification?`<div class="move-verification ${escapeHtml(item.verification.status)}"><strong>${escapeHtml(item.verification.status)}</strong><span>${escapeHtml(item.verification.source)}</span></div>`:''}<a class="transaction-link" href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer">View source ↗</a></div></article>`).join('')}</div>${shown.length<filtered.length?'<button id="moreTransactions" class="secondary-action">Show 100 more updates</button>':''}` : '<div class="empty-state">No transactions match these filters.</div>';
  document.querySelectorAll('.transaction-item').forEach((card,index)=>{card.tabIndex=0;const open=event=>{if(event?.target?.closest('a'))return;openTransactionDetail(shown[index])};card.onclick=open;card.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open(event)}}});
  const more = document.querySelector('#moreTransactions');
  if (more) more.onclick = () => { transactionState.visible += 100; renderTransactions(); };
}

async function loadTransactions(silent = false) {
  if (transactionState.loading) return;
  transactionState.loading = true;
  if (!silent) document.querySelector('#transactionList').innerHTML=loadingState('cards');
  try {
    const response = await fetchApi('/api/transactions'); if (!response.ok) throw new Error('Transactions unavailable');
    const payload = await response.json();
    transactionState.data = payload.transactions.filter(isOfficialMove);
    const stale = payload.stale || response.headers.get('x-courtside-cache') === 'stale';
    const review = payload.manualVerifiedAt ? ' · Includes manual reviews' : '';
    document.querySelector('#transactionTimestamp').textContent = `NBA and team sources${review}${stale ? ' · Saved updates' : ''}`;
    const coverage = payload.coverage;
    const warnings = [];
    if (stale) warnings.push('Saved data; current source checks unavailable');
    if (coverage?.officialFeed !== 'ok') warnings.push('NBA transaction feed unavailable or stale');
    if (coverage?.failedTeams?.length) warnings.push(`Team announcements unavailable/stale: ${coverage.failedTeams.join(', ')}`);
    if (['unconfigured','unavailable'].includes(coverage?.archive)) warnings.push('Announcement archive unavailable on this server');
    document.querySelector('#transactionCoverage').textContent = coverage ? `${coverage.teamFeedsFresh}/${coverage.teamFeedsChecked} team announcement feeds current.${warnings.length ? ' ' + warnings.join('. ') + '.' : ''}` : 'Source coverage unavailable.';
    const teamPicker = document.querySelector('#transactionTeam');
    const knownTeams = new Map(transactionState.data.flatMap(item => moveTeams(item).map(team => [String(team.id), team])));
    const linkedTeam = transactionState.linkedTeam;
    if (linkedTeam && transactionState.team === String(linkedTeam.id)) {
      const resolved = [...knownTeams.values()].find(team => team.abbreviation === linkedTeam.abbreviation) || linkedTeam;
      transactionState.linkedTeam = resolved;
      transactionState.team = String(resolved.id);
      knownTeams.set(transactionState.team, resolved);
    }
    const uniqueTeams = [...knownTeams.values()].sort((a,b)=>a.displayName.localeCompare(b.displayName));
    teamPicker.innerHTML = '<option value="all">All teams</option>' + uniqueTeams.map(team=>`<option value="${team.id}">${escapeHtml(team.displayName)}</option>`).join('');
    const typePicker = document.querySelector('#transactionType');
    const types = [...new Set(transactionState.data.map(item=>item.type))].sort();
    typePicker.innerHTML = '<option value="all">All moves</option>' + types.map(type=>`<option value="${escapeHtml(type)}">${escapeHtml(type)}</option>`).join('');
    const contractPicker = document.querySelector('#transactionContract');
    contractPicker.innerHTML = '<option value="all">All contract types</option>' + [...new Set(transactionState.data.map(item=>item.contractType).filter(Boolean))].sort().map(type=>`<option value="${escapeHtml(type)}">${escapeHtml(type)}</option>`).join('');
    for (const [picker, property] of [[teamPicker,'team'],[typePicker,'type'],[contractPicker,'contract']]) {
      picker.value = transactionState[property];
      if (!picker.value) { transactionState[property] = 'all'; picker.value = 'all'; }
      picker.onchange = () => { transactionState[property] = picker.value; transactionState.visible = 100; renderTransactions(); };
    }
    renderTransactions();
  } catch (error) {
    if (!silent || !transactionState.data.length) document.querySelector('#transactionList').innerHTML = errorState('Transactions are temporarily unavailable','transactions');
    document.querySelector('#transactionCoverage').textContent = 'Updates paused. Previously loaded moves may be stale; retrying while this page is open.';
  } finally { transactionState.loading = false; }
}
document.querySelector('#transactionSearch').oninput = event => { transactionState.query = event.target.value.trim().toLowerCase(); transactionState.visible = 100; renderTransactions(); };
loadTransactions();
setInterval(() => { if (!document.hidden && document.querySelector('#transactionsView').classList.contains('active-view')) loadTransactions(true); }, 60_000);

const money = value => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
async function loadCapOverview() {
  const season = document.querySelector('#capSeason').value;
  const root = document.querySelector('#capOverview'); root.innerHTML = `<section class="panel">${loadingState('cards')}</section>`;
  try {
    const response = await fetchApi(`/api/finance/cap?season=${season}`); if (!response.ok) throw new Error('Cap data unavailable');
    const cap = await response.json();
    const levels = [['Salary cap',cap.cap],['Minimum payroll',cap.minimum],['Luxury tax',cap.tax],['First apron',cap.firstApron],['Second apron',cap.secondApron]];
    root.innerHTML = `<div class="finance-layout"><div class="finance-overview-column"><div class="cap-grid">${levels.map((level,index)=>`<section class="panel cap-card level-${index}"><small>${level[0]}</small><strong>${money(level[1])}</strong><div class="cap-meter"><span style="width:${Math.round(level[1]/cap.secondApron*100)}%"></span></div>${index?`<p>${money(level[1]-cap.cap)} ${level[1]>=cap.cap?'above':'below'} the salary cap</p>`:'<p>Base team spending limit</p>'}</section>`).join('')}</div><section class="panel exception-panel"><div><p class="eyebrow">MID-LEVEL EXCEPTIONS</p><h2>Available mechanisms</h2></div>${[['Non-taxpayer MLE',cap.exceptions.nonTaxpayerMidLevel],['Taxpayer MLE',cap.exceptions.taxpayerMidLevel],['Room MLE',cap.exceptions.roomMidLevel]].map(item=>`<div><small>${item[0]}</small><strong>${money(item[1])}</strong></div>`).join('')}<a href="${escapeHtml(cap.source)}" target="_blank" rel="noreferrer">Official NBA release ↗</a></section></div><div id="payrollRoot"><section class="panel empty-state payroll-loading">Loading team payroll commitments…</section></div></div>`;
    loadPayrolls(season, cap);
  } catch (error) { root.innerHTML = `<section class="panel">${errorState('Official cap information is temporarily unavailable','finance')}</section>`; }
}
document.querySelector('#capSeason').onchange = loadCapOverview;
loadCapOverview();

function payrollStatus(value, cap) {
  if (value >= cap.secondApron) return ['Second apron','danger'];
  if (value >= cap.firstApron) return ['First apron','warning'];
  if (value >= cap.tax) return ['Tax team','warning'];
  if (value >= cap.cap) return ['Over cap','neutral'];
  return ['Under cap','good'];
}

async function loadPayrolls(season, cap) {
  const root = document.querySelector('#payrollRoot');
  try {
    const response = await fetchApi('/api/finance/payrolls'); if (!response.ok) throw new Error('Payrolls unavailable');
    const payload = await response.json();
    if (!payload.seasons.includes(season)) { root.innerHTML = '<section class="panel empty-state">Historical team payroll commitments are not available from this source.</section>'; return; }
    const ranked = [...payload.teams].sort((a,b)=>(b.salaries[season]||0)-(a.salaries[season]||0));
    root.innerHTML = `<section class="panel payroll-panel"><div class="panel-title"><div><p class="eyebrow">ALL-TEAM COMMITMENTS</p><h2>${season} payrolls</h2></div><p class="source-note">Basketball Reference</p></div><div class="table-scroll compact-payroll-scroll"><table class="payroll-table compact-payroll-table"><thead><tr><th>#</th><th>Team</th><th>Committed</th><th>Position</th></tr></thead><tbody>${ranked.map((team,index)=>{const amount=team.salaries[season]||0;const state=payrollStatus(amount,cap);return `<tr data-payroll-team="${team.abbreviation}" tabindex="0"><td>${index+1}</td><td><strong>${escapeHtml(team.displayName)}</strong></td><td>${money(amount)}</td><td><span class="payroll-status ${state[1]}">${state[0]}</span></td></tr>`}).join('')}</tbody></table></div></section><section class="panel contract-panel" id="contractPanel"><div class="contract-controls"><div><p class="eyebrow">SELECTED TEAM FINANCES</p><h2>Player contracts</h2></div><label><span>Team</span><select id="contractTeam" class="team-picker" aria-label="Select team contracts">${ranked.map(team=>`<option value="${team.abbreviation}">${escapeHtml(team.displayName)}</option>`).join('')}</select></label><label><span>Starting season</span><select id="contractSeason" class="team-picker" aria-label="Select contract season">${payload.seasons.map(year=>`<option value="${year}" ${year===season?'selected':''}>${year}</option>`).join('')}</select></label></div><div id="contractContent"><div class="empty-state">Loading player contracts…</div></div></section>`;
    const picker = document.querySelector('#contractTeam'); const seasonPicker = document.querySelector('#contractSeason');
    const refreshContracts=()=>loadTeamContracts(picker.value,seasonPicker.value);
    picker.onchange=()=>{syncRosterTeam(picker.value);refreshContracts()}; seasonPicker.onchange=refreshContracts;
    document.querySelectorAll('[data-payroll-team]').forEach(row=>{const open=()=>{picker.value=row.dataset.payrollTeam;syncRosterTeam(picker.value);refreshContracts()};row.onclick=open;row.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open()}}});
    const selectedAbbreviation=document.querySelector('#teamPicker').selectedOptions[0]?.dataset.abbreviation;
    if (selectedAbbreviation) syncFinanceTeam(selectedAbbreviation);
    else refreshContracts();
  } catch (error) { root.innerHTML = `<section class="panel">${errorState('Team payrolls are temporarily unavailable','finance')}</section>`; }
}

let contractRequest = 0;
async function loadTeamContracts(abbreviation, season) {
  const request = ++contractRequest;
  const root = document.querySelector('#contractContent'); root.innerHTML = '<div class="empty-state">Loading player contracts…</div>';
  if (!abbreviation) {
    root.textContent = 'Contracts are unavailable for this team.';
    return;
  }
  try {
    const response = await fetchApi(`/api/finance/teams/${abbreviation}/contracts`); if (!response.ok) throw new Error('Contracts unavailable');
    const payload = await response.json();
    if (request !== contractRequest || !root.isConnected) return;
    const start = Math.max(0,payload.seasons.indexOf(season)); const future = payload.seasons.slice(start,start+2); if(!future.length)future.push(...payload.seasons.slice(0,2));
    root.innerHTML = `<div class="selected-team-heading"><div><h3>${escapeHtml(abbreviation)} salary commitments</h3><p class="contract-key"><span class="option-badge player">PO</span> Player option <span class="option-badge team">TO</span> Team option</p></div><a class="source-link" href="${escapeHtml(payload.source)}" target="_blank" rel="noreferrer">View source ↗</a></div><div class="table-scroll"><table class="contract-table"><thead><tr><th>Player</th><th>Age</th>${future.map(year=>`<th>${year}</th>`).join('')}<th>Guaranteed</th></tr></thead><tbody>${payload.players.map(player=>`<tr><td><strong>${escapeHtml(player.name)}</strong></td><td>${player.age??'-'}</td>${future.map(year=>`<td class="${year===season?'current-contract':''}">${player.salaries[year]?money(player.salaries[year]):'—'}${player.options?.[year]?`<span class="option-badge ${player.options[year]==='Player option'?'player':'team'}" title="${escapeHtml(player.options[year])}">${player.options[year]==='Player option'?'PO':'TO'}</span>`:''}</td>`).join('')}<td>${player.guaranteed?money(player.guaranteed):'—'}</td></tr>`).join('')}</tbody></table></div><button class="secondary-action show-cap-holds" id="showCapHolds">I want to see projected cap holds</button><div id="capHoldPanel" hidden></div>`;
    document.querySelector('#showCapHolds').onclick=event=>{event.currentTarget.hidden=true;const panel=document.querySelector('#capHoldPanel');panel.hidden=false;panel.innerHTML='<div class="empty-state compact-empty">Loading projected cap holds…</div>';loadCapHolds(abbreviation)};
  } catch (error) {
    if (request === contractRequest && root.isConnected) root.innerHTML = '<div class="empty-state">Player contracts are temporarily unavailable.</div>';
  }
}

async function loadCapHolds(abbreviation) {
  const root = document.querySelector('#capHoldPanel');
  try {
    const response = await fetchApi(`/api/finance/teams/${abbreviation}/cap-holds`); if (!response.ok) throw new Error('Cap holds unavailable');
    const payload = await response.json();
    const rows = payload.holds.flatMap(player => Object.entries(player.holds).filter(([,amount])=>amount>0).map(([season,amount])=>({...player,season,amount}))).sort((a,b)=>a.season.localeCompare(b.season)||b.amount-a.amount);
    root.innerHTML = `<div class="cap-hold-heading"><div><p class="eyebrow">PROJECTED CAP HOLDS</p><h3>Upcoming free-agent charges</h3></div><a class="source-link" href="${escapeHtml(payload.source)}" target="_blank" rel="noreferrer">SalarySwish source ↗</a></div>${rows.length?`<div class="table-scroll"><table class="cap-hold-table"><thead><tr><th>Player</th><th>FA type</th><th>Position</th><th>Season</th><th>Cap hold</th></tr></thead><tbody>${rows.map(row=>`<tr><td><strong>${escapeHtml(row.name)}</strong></td><td><span class="fa-type ${row.type.toLowerCase()}">${row.type}</span></td><td>${escapeHtml(row.position)}</td><td>${row.season}</td><td>${money(row.amount)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty-state">No projected cap holds are listed.</div>'}<p class="cap-hold-note">Cap holds are projected offseason placeholders and can change when a player signs or a team renounces its rights.</p>`;
  } catch (error) { root.innerHTML = '<div class="empty-state">Projected cap holds are temporarily unavailable.</div>'; }
}

const freeAgentState = { players: [], status: localStorage.getItem('freeAgentStatus') || 'Available', type: localStorage.getItem('freeAgentType') || 'all', position:'all', sort:'best', query:'' };
const freeAgentStats = { ppg: 'PPG', rpg: 'RPG', apg: 'APG', bpg: 'BPG', spg: 'SPG' };
function renderFreeAgents() {
  const score = player => (Number(player.stats?.ppg) || 0) + (Number(player.stats?.rpg) || 0) * 0.7 + (Number(player.stats?.apg) || 0) * 0.8;
  const [stat, direction] = freeAgentState.sort.split('-');
  const status = player => player.option || player.availability;
  const players = freeAgentState.players
    .filter(player => (freeAgentState.status === 'all' || player.availability === freeAgentState.status)
      && (freeAgentState.type === 'all' || player.type === freeAgentState.type)
      && (freeAgentState.position === 'all' || player.position === freeAgentState.position)
      && (!freeAgentState.query || player.name.toLowerCase().includes(freeAgentState.query)))
    .sort((a, b) => {
      if (freeAgentState.sort === 'name') return a.name.localeCompare(b.name);
      if (Object.hasOwn(freeAgentStats, stat) || Object.hasOwn(playerColumns, stat)) return comparePlayers(a, b, stat, direction, status);
      return score(b) - score(a) || a.name.localeCompare(b.name);
    });

  const root = document.querySelector('#freeAgentTable');
  if (!players.length) {
    root.innerHTML = '<div class="empty-state designed-empty"><strong>No free agents match</strong><span>Try changing the search, position, status, or free-agent type.</span><button class="secondary-action" data-clear-free-agents>Clear filters</button></div>';
    return;
  }

  root.innerHTML = `<div class="table-scroll"><table class="free-agent-table"><thead><tr><th>Player</th>${playerSortHeader('data-free-agent-sort', 'position', 'Pos', freeAgentState.sort)}${playerSortHeader('data-free-agent-sort', 'age', 'Age', freeAgentState.sort)}${playerSortHeader('data-free-agent-sort', 'weight', 'Weight', freeAgentState.sort)}<th>Type</th>${playerSortHeader('data-free-agent-sort', 'status', 'Option/status', freeAgentState.sort)}<th>Previous</th><th>New team</th>${Object.entries(freeAgentStats).map(([key, label]) => playerSortHeader('data-free-agent-sort', key, label, freeAgentState.sort)).join('')}</tr></thead><tbody>${players.map(player => `<tr><td><button class="box-player free-agent-player" data-free-agent-id="${escapeHtml(player.id || '')}" data-player-name="${escapeHtml(player.name)}" data-player-position="${escapeHtml(player.position)}" data-player-headshot="${escapeHtml(player.headshot || '')}" data-team-name="${escapeHtml(player.newTeam || player.oldTeam || 'NBA free agent')}"><span class="player-cell">${player.headshot ? `<img src="${escapeHtml(player.headshot)}" alt="">` : '<span class="player-placeholder"></span>'}<strong>${escapeHtml(player.name)}</strong></span></button></td><td>${escapeHtml(player.position)}</td><td>${player.age ?? '—'}</td><td>${weightInPounds(player.weight) == null ? '—' : `${Math.round(weightInPounds(player.weight))} lbs`}</td><td><span class="fa-type ${player.type.toLowerCase()}">${escapeHtml(player.type)}</span></td><td>${player.option ? `<span class="fa-option">${escapeHtml(player.option)}</span>` : escapeHtml(player.availability)}</td><td>${escapeHtml(player.oldTeam || '-')}</td><td>${escapeHtml(player.newTeam || '-')}</td>${Object.keys(freeAgentStats).map(key => `<td>${Number.isFinite(player.stats?.[key]) ? player.stats[key].toFixed(1) : '—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  root.querySelectorAll('.free-agent-player[data-free-agent-id]').forEach(button => {
    button.onclick = () => {
      const freeAgent = players.find(player => String(player.id) === String(button.dataset.freeAgentId));
      openPlayerProfile(button.dataset.freeAgentId, {
        id: button.dataset.freeAgentId,
        idProvider: 'nba',
        espnId: freeAgent?.espnId || null,
        name: button.dataset.playerName,
        position: button.dataset.playerPosition,
        headshot: button.dataset.playerHeadshot,
        stats: freeAgent?.stats
      }, button.dataset.teamName);
    };
  });
  root.querySelectorAll('[data-free-agent-sort]').forEach(button => {
    button.onclick = () => {
      const key = button.dataset.freeAgentSort;
      const tableScroll = root.querySelector('.table-scroll').scrollLeft;
      freeAgentState.sort = nextPlayerSort(key, freeAgentState.sort);
      document.querySelector('#freeAgentSort').value = freeAgentState.sort;
      renderFreeAgents();
      root.querySelector('.table-scroll').scrollLeft = tableScroll;
      root.querySelector(`[data-free-agent-sort="${key}"]`)?.focus({ preventScroll: true });
    };
  });
}

async function loadFreeAgents() {
  document.querySelector('#freeAgentTable').innerHTML=loadingState('table');
  try {
    const response = await fetchApi('/api/free-agents'); if (!response.ok) throw new Error('Free agents unavailable');
    const payload = await response.json(); freeAgentState.players = payload.players;
    document.querySelector('#freeAgentTimestamp').textContent = `${payload.players.length} tracked players · Official NBA tracker${payload.statsSeason ? ` · Blocks and steals may use ${payload.statsSeason} NBA season averages` : ''}`;
    const status = document.querySelector('#freeAgentStatus'); const type = document.querySelector('#freeAgentType'); const position=document.querySelector('#freeAgentPosition'); const sort=document.querySelector('#freeAgentSort'); const search=document.querySelector('#freeAgentSearch'); status.value=freeAgentState.status;type.value=freeAgentState.type;
    position.innerHTML='<option value="all">All positions</option>'+[...new Set(payload.players.map(player=>player.position).filter(Boolean))].sort().map(value=>`<option>${escapeHtml(value)}</option>`).join('');
    position.value = freeAgentState.position;
    sort.value = freeAgentState.sort;
    status.onchange=()=>{freeAgentState.status=status.value;localStorage.setItem('freeAgentStatus',status.value);renderFreeAgents()}; type.onchange=()=>{freeAgentState.type=type.value;localStorage.setItem('freeAgentType',type.value);renderFreeAgents()}; position.onchange=()=>{freeAgentState.position=position.value;renderFreeAgents()};sort.onchange=()=>{freeAgentState.sort=sort.value;renderFreeAgents()};search.oninput=()=>{freeAgentState.query=search.value.trim().toLowerCase();renderFreeAgents()};
    renderFreeAgents();
  } catch (error) { document.querySelector('#freeAgentTable').innerHTML = errorState('The free-agent tracker is temporarily unavailable','free-agents'); }
}
loadFreeAgents();

const movesPanels = { official: 'officialMoves', reports: 'reportedMoves', fantasy: 'fantasyArticles' };
function setMovesSection(section) {
  for (const [key, id] of Object.entries(movesPanels)) document.getElementById(id).hidden = key !== section;
  document.querySelectorAll('[data-moves-section]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.movesSection === section));
  });
}
document.querySelectorAll('[data-moves-section]').forEach(button => {
  button.onclick = () => setMovesSection(button.dataset.movesSection);
});

let newsRequest;
function loadShamsUpdates() {
  if (newsRequest) return newsRequest;
  newsRequest = (async () => {
    const feeds = await Promise.allSettled(['/api/news', '/api/shams-updates?limit=25'].map(async url => {
      const response = await fetchApi(url);
      if (!response.ok) throw new Error('News unavailable');
      return (await response.json()).updates || [];
    }));
    const stories = new Map();
    for (const item of feeds.flatMap(feed => feed.status === 'fulfilled' ? feed.value : [])) {
      try {
        const url = new URL(item.url);
        if (!['https:', 'http:'].includes(url.protocol) || !item.headline) continue;
        const key = url.origin + url.pathname;
        if (!stories.get(key)?.image) stories.set(key, item);
      } catch (_) { continue; }
    }
    const fantasy = item => /\b(fantasy|waiver wire|streaming pickups)\b/i.test(`${item.headline} ${item.description || ''}`);
    const sorted = [...stories.values()].sort((a, b) => (Date.parse(b.published) || 0) - (Date.parse(a.published) || 0));
    const render = (id, items, empty) => {
      const root = document.getElementById(id);
      if (feeds.every(feed => feed.status === 'rejected') && root.querySelector('.news-story')) return;
      root.innerHTML = items.length ? items.map(item => {
        const date = item.published && Number.isFinite(Date.parse(item.published)) ? new Date(item.published).toLocaleDateString() : '';
        const thumbnail = typeof item.image === 'string' && item.image.startsWith('https://') ? item.image : 'courtside-mark.svg';
        return `<article class="news-story"><h2><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer"><img class="story-thumb" loading="lazy" referrerpolicy="no-referrer" src="${escapeHtml(thumbnail)}" alt="">${escapeHtml(item.headline)} <span aria-hidden="true">↗</span></a></h2><p class="muted">${escapeHtml([item.byline || item.source, date].filter(Boolean).join(' · '))}</p></article>`;
      }).join('') : `<p class="empty-state">${feeds.every(feed => feed.status === 'rejected') ? 'News is temporarily unavailable.' : empty}</p>`;
      root.querySelectorAll('.story-thumb').forEach(image => {
        image.onerror = () => { image.onerror = null; image.src = 'courtside-mark.svg'; };
      });
    };
    render('shamsUpdateList', sorted.filter(item => !fantasy(item)), 'No reports or commentary in the latest feed.');
    render('fantasyArticleList', sorted.filter(fantasy), 'No fantasy articles in the latest feed.');
  })().finally(() => { newsRequest = null; });
  return newsRequest;
}
loadShamsUpdates();
setInterval(() => {
  if (!document.hidden && document.querySelector('#transactionsView').classList.contains('active-view')) loadShamsUpdates();
}, 60_000);

// Cross-feature navigation and personalized surfaces.
const comparisonState = [];
let comparisonRequest = 0;
const searchDialog=document.querySelector('#searchDialog');
const closeSearch = bindHeaderPopover(document.querySelector('#searchButton'), searchDialog, 'inline', () => {
  document.querySelector('#globalSearchInput').focus();
});
document.querySelector('#closeSearch').onclick = closeSearch;
let searchTimer = null;
const searchResultsCache = new Map();
let searchRequest = 0;
let searchController = null;
function renderSearchResults(results) {
  const root = document.querySelector('#searchResults');
  root.innerHTML = results.length ? results.map((item, index) => `<button class="search-result" data-search-index="${index}">${item.logo || item.headshot ? `<img src="${escapeHtml(item.logo || item.headshot)}" alt="" loading="lazy">` : '<span class="search-icon" aria-hidden="true">&#8981;</span>'}<span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.subtitle)}</small></span><em>${escapeHtml(item.kind)}</em></button>`).join('') : '<div class="empty-state compact-empty">No matching players, teams, or games.</div>';
  root.querySelectorAll('[data-search-index]').forEach(button => button.onclick = () => {
    const item = results[Number(button.dataset.searchIndex)];
    closeSearch();
    if (item.kind === 'team') return openTeamRoster(item.id);
    if (item.kind === 'player') return openPlayerProfile(item.id, { id:item.id, idProvider:item.idProvider, espnId:item.espnId, stats:item.stats, name:item.name, position:item.position, headshot:item.headshot }, item.teamName);
    activateView('scores');
    const game = games.find(game => String(game.id) === String(item.id));
    if (game) showScoreDetails(game);
  });
}
document.querySelector('#globalSearchInput').oninput = event => {
  clearTimeout(searchTimer);
  searchController?.abort();
  const request = ++searchRequest;
  const query = event.target.value.trim();
  const key = query.toLowerCase();
  const root = document.querySelector('#searchResults');
  if (query.length < 2 || query.length > 60) {
    root.innerHTML = '<div class="empty-state compact-empty">Enter 2 to 60 characters.</div>';
    return;
  }
  const cached = searchResultsCache.get(key);
  if (cached && Date.now() - cached.time < 60000) { renderSearchResults(cached.results); return; }
  root.innerHTML = '<div class="empty-state compact-empty">Searching players, teams, and games...</div>';
  searchTimer = setTimeout(async () => {
    const controller = new AbortController();
    searchController = controller;
    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal:controller.signal });
      if (!response.ok) throw new Error('Search unavailable');
      const payload = await response.json();
      if (request !== searchRequest) return;
      if (searchResultsCache.size >= 50) searchResultsCache.delete(searchResultsCache.keys().next().value);
      searchResultsCache.set(key, { time:Date.now(), results:payload.results });
      renderSearchResults(payload.results);
    } catch (error) {
      if (error.name !== 'AbortError' && request === searchRequest) root.innerHTML = '<div class="empty-state compact-empty">Search is temporarily unavailable. Try again.</div>';
    }
  }, 150);
};
searchDialog.addEventListener('close', () => { clearTimeout(searchTimer); searchController?.abort(); searchRequest++; });
async function renderFavoriteDashboard() {
  if (window.CourtsideFeatures) return window.CourtsideFeatures.favorite();
}

async function openTeamInjuries(team) {
  activateView('injuriesView');
  const view = document.querySelector('#injuriesView');
  const search = view.querySelector('#injurySearch');
  search.value = team.displayName || team.abbreviation;
  search.dispatchEvent(new Event('input'));
  const findTeam = () => view.querySelector(`[data-injury-team="${CSS.escape(team.abbreviation)}"]`);
  if (!findTeam()) await loadInjuries();
  if (!view.classList.contains('active-view')) return;
  const destination = findTeam() || view.querySelector('h1');
  destination.tabIndex = -1;
  destination.focus({ preventScroll: true });
  destination.scrollIntoView({ block: 'start', behavior: motionPreference.matches ? 'instant' : 'smooth' });
}

function openTeamMoves(team) {
  const match = transactionState.data.flatMap(moveTeams).find(entry => entry.abbreviation === team.abbreviation);
  const linkedTeam = match || team;
  const id = String(linkedTeam.id);
  Object.assign(transactionState, { linkedTeam, team: id, type: 'all', contract: 'all', query: '', visible: 100 });
  const picker = document.querySelector('#transactionTeam');
  if (![...picker.options].some(option => option.value === id)) picker.add(new Option(linkedTeam.displayName, id));
  picker.value = id;
  document.querySelector('#transactionType').value = 'all';
  document.querySelector('#transactionContract').value = 'all';
  document.querySelector('#transactionSearch').value = '';
  setMovesSection('official');
  activateView('transactionsView');
  if (transactionState.data.length) renderTransactions();
  else if (!transactionState.loading) loadTransactions();
  picker.focus({ preventScroll: true });
  document.querySelector('#transactionsView').scrollIntoView({ block: 'start', behavior: motionPreference.matches ? 'instant' : 'smooth' });
}

function renderTeamHero(roster, standing, report) {
  const team = roster.team;
  const reported = report?.teams.find(entry => entry.abbreviation === team.abbreviation)?.injuries || [];
  const byPlayer = new Map(reported.map(injury => [String(injury.athleteId), injury.status]));
  const ir = /injured reserve|^ir$/i;
  const unavailable = /^(out|inactive|suspended|ir|injured reserve)$/i;
  const statuses = roster.players.map(player => {
    const injury = byPlayer.get(String(player.id)) || player.injuries[0]?.status;
    if (ir.test(player.status) || ir.test(injury || '')) return 'IR';
    return /^active$/i.test(player.status) && !unavailable.test(injury || '') ? 'Active' : null;
  });
  const reserve = statuses.filter(status => status === 'IR').length;
  const active = statuses.filter(status => status === 'Active').length;
  const teamLogo = `<img class="team-hero-mark" src="${escapeHtml(teamLogoPath(team.abbreviation))}" alt="">`;
  document.querySelector('#teamHero').innerHTML = `${teamLogo}<h1>${escapeHtml(team.displayName)}${standing ? ` <span class="roster-record">(${standing.wins}–${standing.losses})</span>` : ''}</h1><dl class="team-hero-counts"><div><dt>IR</dt><dd>${reserve}</dd></div><div><dt>Active</dt><dd>${active}</dd></div></dl>`;
}

async function renderTeamDashboard(roster) {
  const root = document.querySelector('#teamDashboard');
  root.innerHTML = '<section class="panel empty-state compact-empty">Loading team dashboard…</section>';
  const team = roster.team;
  const read = async path => {
    try {
      const response = await fetchApi(path);
      return response.ok ? await response.json() : null;
    } catch (_) { return null; }
  };
  const [standings, report, transactions] = await Promise.all([
    read(`/api/standings?season=${currentSeasonEndYear()}`), read('/api/injuries'), read('/api/transactions')
  ]);
  if (rosterState.roster !== roster) return;
  const standing = standings?.conferences.flatMap(group => group.teams).find(entry => String(entry.id) === String(team.id));
  renderTeamHero(roster, standing, report);
  const injuries = report?.teams.find(entry => entry.abbreviation === team.abbreviation)?.injuries || [];
  const moves = transactions?.transactions.filter(item => moveTeams(item).some(entry => entry.abbreviation === team.abbreviation) && isOfficialMove(item)).slice(0, 3) || [];
  root.innerHTML = `<section class="team-summary-grid">
    <article class="panel team-season-record">
      <h2>Season splits</h2>
      ${standing ? `${standing.seed ? `<p>Seed ${standing.seed}</p>` : ''}
      <dl class="team-record-splits"><div><dt>Home</dt><dd>${escapeHtml(standing.home)}</dd></div><div><dt>Away</dt><dd>${escapeHtml(standing.away)}</dd></div><div><dt>Last 10</dt><dd>${escapeHtml(standing.lastTen)}</dd></div></dl>` : '<p>Standings unavailable</p>'}
    </article>
    <article class="panel team-availability"><h2>Injuries</h2><strong>${report ? injuries.length : '—'}</strong><p>${report ? 'Players on the report' : 'Report unavailable'}</p><button type="button" class="team-summary-link" data-team-injuries>View injury report <span aria-hidden="true">→</span></button></article>
    <article class="panel team-recent-moves"><h2>Recent moves</h2>${moves.length ? `<ul>${moves.map(move => `<li>${escapeHtml(move.description)}</li>`).join('')}</ul>` : `<p>${transactions ? 'No recent moves listed.' : 'Moves unavailable'}</p>`}<button type="button" class="team-summary-link" data-team-moves>View team moves <span aria-hidden="true">→</span></button></article>
  </section>`;
  root.querySelector('[data-team-injuries]').onclick = () => openTeamInjuries(team);
  root.querySelector('[data-team-moves]').onclick = () => openTeamMoves(team);
}

function updateCompareTray(){const tray=document.querySelector('#compareTray');tray.hidden=!comparisonState.length;document.querySelector('#compareCount').textContent=`${comparisonState.length} player${comparisonState.length===1?'':'s'} selected`;document.querySelector('#openComparison').disabled=comparisonState.length<2}
document.querySelector('#playerDialog').addEventListener('click',event=>{if(!event.target.closest('.add-comparison')||!currentProfileCandidate)return;addFantasyComparison(currentProfileCandidate,currentProfileCandidate.teamName,currentProfileCandidate.profile).catch(error=>{event.target.textContent=error.message})});
document.querySelector('#clearComparison').onclick=()=>{comparisonState.splice(0);updateCompareTray()};
function fantasyProductionMarkup(profile, games = null) {
  const production = CourtsideFantasyAnalysis.production(profile?.history);
  const projected = CourtsideFantasyAnalysis.baseline(production, games);
  const display = value => value == null ? 'Unavailable' : Number(value).toFixed(1);
  return `<div class="fantasy-production"><p class="eyebrow">${escapeHtml(production.season)} production</p><div><span>Fantasy PTS / game</span><strong>${display(production.points)}</strong></div><div><span>Minutes / game</span><strong>${display(production.minutes)}</strong></div><div><span>Games played</span><strong>${production.gamesPlayed ?? 'Unavailable'}</strong></div><div><span>Next 7 days: scheduled games</span><strong>${games ?? 'Unavailable'}</strong></div><div><span>7-day baseline projection</span><strong>${display(projected)}</strong></div></div>`;
}
async function addFantasyComparison(player, teamName, profile = null) {
  const id = String(player.espnId || player.id);
  const key = `${player.idProvider === 'nba' && !player.espnId ? 'nba' : 'espn'}:${id}`;
  if (comparisonState.some(item => (item.comparisonKey || `espn:${item.espnId || item.id}`) === key)) return;
  if (comparisonState.length >= 3) throw new Error('Comparison is full. Clear selected players to compare others.');
  comparisonState.push({ ...player, id, teamName, profile, latest: profile?.history?.at(-1), comparisonKey: key });
  updateCompareTray();
}
document.querySelector('#openComparison').onclick = async () => {
  const request = ++comparisonRequest;
  const root = document.querySelector('#comparisonContent');
  const selection = [...comparisonState];
  const players = selection.map(player => ({ ...player }));
  root.innerHTML = '<h2 id="comparisonTitle">Player comparison</h2><p role="status">Loading fantasy production...</p>';
  document.querySelector('#comparisonDialog').showModal();
  const start = new Date();
  const date = `${start.getFullYear()}-${String(start.getMonth()+1).padStart(2,'0')}-${String(start.getDate()).padStart(2,'0')}`;
  const demo = players.every(player => player.profile?.source === 'Fictional demo data') ? window.courtsideDemoResponse : null;
  const get = async url => { const response = demo?.(url) ?? await fetch(url); if (!response.ok) throw new Error('Unavailable'); return response.json(); };
  const [schedule] = await Promise.all([
    get(`/api/schedule?start=${date}&days=7`).catch(() => null),
    Promise.all(players.map(async player => {
      if (player.idProvider === 'nba' && !player.espnId) return;
      try { player.profile = await get(`/api/players/${player.espnId || player.id}`); } catch (_) { player.profile = null; }
    }))
  ]);
  // A closed/reopened dialog must not be replaced by an older comparison.
  if (request !== comparisonRequest || !root.isConnected || !document.querySelector('#comparisonDialog').open || comparisonState.some((player,index) => player !== selection[index]) || comparisonState.length !== selection.length) return;
  const labels = ['PTS','REB','AST','STL','BLK','TO'];
  root.innerHTML = `<h2 id="comparisonTitle">Fantasy player comparison</h2><p class="muted">PTS + 1.2 REB + 1.5 AST + 3 STL + 3 BLK - TO. Production uses current regular-season averages. The 7-day baseline assumes the player appears in every remaining scheduled game, without role, matchup, or injury adjustments.</p><div class="comparison-grid">${players.map(player => {
    const production = CourtsideFantasyAnalysis.production(player.profile?.history);
    const currentTeam = player.teamCode || schedule?.days?.flatMap(day => (day.games || []).flatMap(game => [game.home,game.away])).find(team => team.displayName === player.teamName)?.abbreviation || Object.entries(teams).find(([,team]) => [team.city,team.name].filter(Boolean).join(' ') === player.teamName)?.[0];
    const games = CourtsideFantasyAnalysis.scheduledGames(schedule, currentTeam);
    const values = production.values;
    const source = player.profile?.source === 'Fictional demo data' ? 'Fictional demo data' : 'ESPN season averages';
    return `<article>${player.headshot ? `<img src="${escapeHtml(player.headshot)}" alt="">` : ''}<h3>${escapeHtml(player.name)}</h3><p>${escapeHtml(player.teamName)} | ${escapeHtml(player.position)}</p>${fantasyProductionMarkup(player.profile,games)}${labels.map(label => `<div><span>${label} / game</span><strong>${escapeHtml(values?.[label] ?? (label === 'TO' ? values?.TOV : null) ?? 'Unavailable')}</strong></div>`).join('')}<p>Source: ${source}. Small samples can be misleading; unavailable data is not zero.</p></article>`;
  }).join('')}</div>`;
};
document.querySelector('#closeComparison').onclick=()=>document.querySelector('#comparisonDialog').close();

function openTransactionDetail(item){if(!item)return;const root=document.querySelector('#transactionDetail');const proof=item.verification;root.innerHTML=`<p class="eyebrow">${escapeHtml(item.type)} · ${item.date?new Date(item.date).toLocaleDateString():'Date unavailable'}</p><h2 id="transactionDialogTitle">${escapeHtml(item.team.displayName)}</h2><div class="transaction-detail-head">${item.player?.headshot?`<img src="${escapeHtml(item.player.headshot)}" alt="">`:item.team.logo?`<img src="${escapeHtml(item.team.logo)}" alt="">`:''}<p>${escapeHtml(item.description)}</p></div>${item.contract?`<section class="profile-section"><h3>Contract terms</h3><p>${item.contract.years} year${item.contract.years===1?'':'s'} · ${money(item.contract.value)}${item.contract.details?` · ${escapeHtml(item.contract.details)}`:''}</p></section>`:''}<section class="profile-section"><h3>Verification</h3><p>${proof?`${escapeHtml(proof.status)} via ${escapeHtml(proof.source)}. ${escapeHtml(proof.detail)}`:'This move is shown from the linked league or reporting source.'}</p><a class="source-link" href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer">Open original source ↗</a></section>`;document.querySelector('#transactionDialog').showModal()}
document.querySelector('#closeTransactionDialog').onclick=()=>document.querySelector('#transactionDialog').close();
document.querySelectorAll('[data-refresh]').forEach(button=>button.onclick=()=>{button.disabled=true;button.textContent='Refreshing...';const tasks={transactions:()=>Promise.all([loadTransactions(),loadShamsUpdates()]),'free-agents':loadFreeAgents,standings:loadStandings,injuries:loadInjuries,finance:loadCapOverview,schedule:loadScheduleHub,futures:loadAwardLadders};const task=tasks[button.dataset.refresh]?.();Promise.resolve(task).finally(()=>{button.disabled=false;button.textContent='Refresh'})});
document.body.addEventListener('click',event=>{const view=event.target.closest('[data-empty-view]');if(view)activateView(view.dataset.emptyView);const retry=event.target.closest('[data-retry]');if(retry){const tasks={transactions:loadTransactions,'free-agents':loadFreeAgents,'shams-updates':loadShamsUpdates,standings:loadStandings,injuries:loadInjuries,finance:loadCapOverview,schedule:loadScheduleHub,teams:loadTeams,roster:()=>loadRoster(document.querySelector('#teamPicker').value)};tasks[retry.dataset.retry]?.()}if(event.target.closest('[data-clear-free-agents]')){freeAgentState.status='all';freeAgentState.type='all';freeAgentState.position='all';freeAgentState.sort='best';freeAgentState.query='';document.querySelector('#freeAgentStatus').value='all';document.querySelector('#freeAgentType').value='all';document.querySelector('#freeAgentPosition').value='all';document.querySelector('#freeAgentSort').value='best';document.querySelector('#freeAgentSearch').value='';renderFreeAgents()}});

function renderRecap(summary) {
  const keyPlays = (summary.plays || []).filter(play => play.scoring && play.period >= 4).slice(0,5);
  const teamsPlayed = (summary.boxscore || []).map(group => {
    const players = (group.sections || []).flatMap(section => section.athletes || []);
    const starters = players.filter(player => player.starter && !player.didNotPlay);
    const absent = players.filter(player => player.didNotPlay);
    if (!starters.length && !absent.length) return '';
    const names = rows => [...new Set(rows.map(row => row.name))].map(escapeHtml).join(', ');
    return `<section><h4>${escapeHtml(group.team.displayName || group.team.abbreviation)}</h4>
      ${starters.length ? `<p><strong>Starters</strong> ${names(starters)}</p>` : ''}
      ${absent.length ? `<p><strong>Did not play</strong> ${names(absent)}</p>` : ''}</section>`;
  }).join('');
  const lineup = teamsPlayed ? `<details class="game-lineups"><summary>Starting lineups &amp; DNPs</summary><div>${teamsPlayed}</div></details>` : '';
  return `<section class="recap">${lineup}<h3>Late scoring plays</h3>${renderPlayByPlay(keyPlays)}</section>`;
}
