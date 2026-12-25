// Optional real-browser integration test. Requires Node 22+ and Edge/Chromium.
// No npm/browser download and no production league data are used.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { createStore } = require('../lib/fantasy-store');
const { createFantasyHandler } = require('../lib/fantasy-api');
const { requestHandler } = require('../server');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'courtside-fantasy-browser-'));
  const artifacts = path.resolve(__dirname, '..', '.visual-profile-fantasy');
  const handler = createFantasyHandler({
    store: createStore({ FANTASY_DATA_DIR: path.join(temporary, 'leagues') }),
    catalogLoader: async () => Array.from({ length: 24 }, (_, i) => ({ id: String(i + 1), name: `Test Player ${String(i + 1).padStart(2, '0')}`, team: i % 2 ? 'NYK' : 'BOS', position: i % 3 ? 'G' : 'C' })),
    provider: { scoreboard: async () => ({ coverageComplete: true, games: [] }), injuries: async () => ({ teams: [{ injuries: Array.from({ length: 24 }, (_, i) => ({ athleteId: String(i + 1), status: 'Out' })) }] }) }
  });
  const server = http.createServer((req, res) => {
    const route = new URL(req.url, 'http://localhost').pathname;
    // Fixed feeds let both layouts run without contacting the NBA.
    if (route === '/api/free-agents') return res.end(JSON.stringify({players:[
      {id:'201145',name:'Jeff Green',position:'F',type:'UFA',availability:'Available',stats:{ppg:11.6}}
    ]}));
    if (route === '/api/free-agents/201145/history') return res.end(JSON.stringify({
      history:[{season:'2007-08',team:'SEA',values:{GP:80,PTS:10.5}},
        {season:'2025-26',team:'HOU',salary:'$2,296,274',values:{GP:30,PTS:2.2}}],
      contracts:[{team:'Houston Rockets',date:'Jul 9, 2025',years:'1',total:'$3,634,153'}],
      source:'https://www.basketball-reference.com/', contractSource:'https://www.salaryswish.com/'
    }));
    const cleveland = {id:'5', abbreviation:'CLE', displayName:'Cleveland Cavaliers'};
    const teams = [cleveland, {id:'east0', abbreviation:'CHI', displayName:'Chicago Bulls'},
      {id:'west0', abbreviation:'SA', displayName:'San Antonio Spurs'}];
    if (route === '/api/teams') return res.end(JSON.stringify({teams}));
    if (route === '/api/finance/cap') return res.end(JSON.stringify({exceptions:{},cap:100,secondApron:200}));
    const seasons = ['2026-27'];
    if (route === '/api/finance/payrolls') return res.end(JSON.stringify({seasons,
      teams:teams.map(team => ({...team, abbreviation:team.abbreviation === 'SA' ? 'SAS' : team.abbreviation, salaries:{}}))
    }));
    const contract = route.match(/^\/api\/finance\/teams\/(CLE|CHI|SAS)\/contracts$/);
    if (contract) return res.end(JSON.stringify({seasons, players:[{name:contract[1]+' Player',salaries:{}}]}));
    const team = teams.find(item => route === '/api/teams/'+item.id+'/roster');
    if (team) return res.end(JSON.stringify({
      team, coaches:[{name:'Test Coach', role:'Head Coach', headshot:'/courtside-mark.svg',
        record:{years:1,wins:18,losses:11}}], players:Array.from({length:12}, (_,i)=>({
        id:String(i+1), name:'Roster Player ' + (i+1), jersey:String(i), position:'G',
        age:25, height:'6 ft', weight:'185 lbs', experience:3, college:'Ohio', status:'Active', injuries:[]
      }))
    }));
    if (route === '/api/players/1234') return res.end(JSON.stringify({
      recentPoints: [19, 25, 12, 31, 21].map((points,i) => ({id:'123457',points, date:'2026-12-0'+(i+1)+'T18:00Z', opponent:'BOS'})),
      nextGame:{id:'123456',name:'Spurs at Knicks',date:'2099-12-25T17:00Z'},
      history: [{ season:'2026-27', team:'NY', values:{ PTS:'21.6' } }]
    }));
    if (route === '/api/scoreboard') {
      const side = (abbreviation, name, score) => ({ abbreviation, name, score, displayName:name, record:'15-10' });
      const game = { id:'123456', date:'2026-12-25T17:00Z', venue:'Madison Square Garden', venueLocation:'New York, NY',
        away:side('SA','Spurs',110), home:side('NY','Knicks',111),
        status:{ state:'in',period:5,clock:'1:23' } };
      return res.end(JSON.stringify({games:[game, {...game,id:'123457',away:{...game.away,score:99},home:{...game.home,score:104},status:{state:'post',completed:true,detail:'Final'}}]}));
    }
    if (route === '/api/games/123457') {
      const away = { abbreviation:'SA', displayName:'Spurs', score:99, lineScores:[25,25,25,24] };
      const home = { abbreviation:'NY', displayName:'Knicks', score:104, lineScores:[26,26,26,26] };
      return res.end(JSON.stringify({ game:{away,home}, plays:[], teamStats:[],
        boxscore:[away,home].map(team => ({team, sections:[{labels:['PTS'], athletes:[
          {id:'1234',name:team.displayName+' Guard',starter:true,stats:['24']},
          {id:'1235',name:team.displayName+' Forward',didNotPlay:true,stats:[]}
        ]}]})) }));
    }
    if (route === '/api/games/123456') {
      return res.end(JSON.stringify({ matchup: {
        series:[{title:'Regular Season Series',summary:'New York leads 1–0',meetings:[
          { id:'123457',date:'2026-11-12T20:00Z', teams:[{code:'SA',score:'99'},{code:'NY',score:'104'}] }
        ]}],
        teams:['SA','NY'].map((code,i) => ({ code, form:['W','L','W','W','L'],
          averages:['111.2','42.1','25.0'], scorer:i ? 'Test Guard' : 'Test Forward' }))
      }}));
    }
    if (route === '/api/schedule') {
      const game = { id: '123456', date: '2026-12-25T17:00Z', status: { state: 'pre' },
        away: { abbreviation: 'SA', displayName:'San Antonio Spurs' }, home: { abbreviation: 'NY', displayName: 'New York Knicks' },
        venue: 'Madison Square Garden', venueLocation: 'New York, NY' };
      return res.end(JSON.stringify({ days: ['2026-12-25','2026-12-31','2027-01-01','2027-02-21','2027-05-02'].map(date =>
        ({ date, count:1, games:[{ ...game, date:date+'T17:00Z', postseason:date==='2027-05-02' }] })), source: 'Fixture' }));
    }
    if (route === '/api/awards') {
      return res.end(JSON.stringify({ ladders: ['mvp', 'rookie', 'ppg'].map(id => ({
        id, title: id.toUpperCase(), stale:id === 'rookie', date: '2026-12-01', url: 'https://www.nba.com/',
        players:[{ rank:1, player:'Test Player', team:'BOS', stats:'25 PPG',
          ...(id === 'ppg' ? {espnId:'3945274'} : {id:'1643411'}) }]
      })) }));
    }
    if (route === '/api/standings') {
      const conferences = ['east', 'west'].map(id => ({
        id, name: id === 'east' ? 'Eastern' : 'Western',
        teams: Array.from({ length: 10 }, (_, index) => ({
          id: id + index, seed: index + 1, displayName: 'Team ' + (index + 1),
          logo: '/team-logos/' + (id === 'east' ? 'bos' : 'lal') + '.png',
          wins: 20 - index, losses: index, pct: '.600', gb: index
        }))
      }));
      return res.end(JSON.stringify({ conferences, season: 2027 }));
    }
    if (route === '/api/injuries') {
      return res.end(JSON.stringify({ teams: [
        { displayName: 'Boston Celtics', abbreviation: 'BOS', injuries: [{ player: 'Player Green', returnDate:'2026-12-26' }] },
        { displayName: 'Los Angeles Lakers', abbreviation: 'LAL', injuries: [{ player: 'Player Gold' }] }
      ] }));
    }
    if (route.startsWith('/api/') && !route.startsWith('/api/fantasy/')) {
      res.writeHead(503);
      return res.end('Live feed disabled in browser tests');
    }
    return route.startsWith('/api/fantasy/') ? handler(req, res, route) : requestHandler(req, res);
  });
  let browser, socket;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const executable = process.env.BROWSER_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
    const profile = path.join(temporary, 'browser');
    browser = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
    let launchError; browser.on('error', error => { launchError = error; });
    let port;
    for (let i = 0; i < 100; i++) {
      if (launchError) throw launchError;
      try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; break; } catch (_) { await delay(200); }
    }
    assert.ok(port, 'browser should start');
    const debug = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    socket = new WebSocket(debug.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    let nextId = 0; const waiting = new Map(); const errors = [];
    socket.onmessage = event => {
      const payload = JSON.parse(event.data);
      if (payload.method === 'Runtime.exceptionThrown') errors.push(payload.params.exceptionDetails.text + ': ' + (payload.params.exceptionDetails.exception?.description || ''));
      if (!payload.id) return;
      const pending = waiting.get(payload.id); if (!pending) return;
      waiting.delete(payload.id); clearTimeout(pending.timer);
      if (payload.error) pending.reject(new Error(payload.error.message)); else pending.resolve(payload.result);
    };
    function send(method, params = {}, sessionId) {
      return new Promise((resolve, reject) => {
        const id = ++nextId;
        const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
        waiting.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      });
    }
    async function page(mobile = false) {
      const { browserContextId } = await send('Target.createBrowserContext');
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      await send('Runtime.enable', {}, sessionId); await send('Page.enable', {}, sessionId);
      await send('Emulation.setDeviceMetricsOverride', { width: mobile ? 390 : 1440, height: mobile ? 844 : 1000, deviceScaleFactor: 1, mobile }, sessionId);
      const evaluate = async expression => {
        const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
      };
      const wait = async expression => {
        for (let i = 0; i < 100; i++) { if (await evaluate(expression)) return; await delay(100); }
        throw new Error(`Browser condition timed out: ${expression}; notice: ${await evaluate('document.querySelector("#fantasyNotice")?.textContent')}; runtime errors: ${errors.join('; ')}`);
      };
      return { sessionId, evaluate, wait, navigate: url => send('Page.navigate', { url }, sessionId) };
    }
    await fs.mkdir(artifacts, { recursive: true });
    async function capture(target, label) {
      await send('Page.bringToFront', {}, target.sessionId);
      await target.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
      const shot = await send('Page.captureScreenshot', { format: 'png' }, target.sessionId);
      await fs.writeFile(path.join(artifacts, label + '.png'), Buffer.from(shot.data, 'base64'));
    }
    const owner = await page(); const friend = await page(true);
    for (const target of [owner, friend]) {
      const size = target === owner ? 'desktop' : 'mobile';
      await send('Network.enable', {}, target.sessionId);
      await send('Network.setBlockedURLs', { urls:['*cdn.nba.com/headshots/*','*espncdn.com/i/headshots/*'] }, target.sessionId);
      await target.navigate(`${base}/#standings`);
      await target.wait('document.querySelector("#welcomeDialog")?.open');
      await target.evaluate('document.querySelector("#skipWelcome").click()');
      await target.wait('document.querySelectorAll(".conference-table").length === 2');
      assert.match(await target.evaluate('document.querySelector(".conference-table h2").textContent'), /Western/);
      await capture(target, 'standings-' + size);
      if (size === 'desktop') {
        const point = await target.evaluate(`(() => {
          const box = document.querySelector('#nav [data-view="scores"]').getBoundingClientRect();
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        })()`);
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point }, target.sessionId);
        await target.wait(`getComputedStyle(document.querySelector('#nav [data-view="scores"]'), '::before').opacity === '1'`);
        assert.equal(await target.evaluate('document.querySelector("#nav .active").dataset.view'), 'standings');
        await capture(target, 'navbar-hover');
      }
      await target.evaluate('document.querySelector("#standingsDetails").click()');
      assert.equal(await target.evaluate('getComputedStyle(document.querySelector(".conference-table th:last-child")).display'), 'table-cell');
      await target.evaluate(`document.querySelector('[data-view="injuriesView"]').click()`);
      await target.wait('document.querySelectorAll(".injury-team").length === 2');
      assert.equal(await target.evaluate('document.querySelector(".return-date").textContent'), '2026-12-26');
      for (const term of ['gold', 'Lakers']) {
        await target.evaluate(`document.querySelector('#injurySearch').value = '${term}'; document.querySelector('#injurySearch').dispatchEvent(new Event('input'))`);
        assert.equal(await target.evaluate('document.querySelectorAll(".injury-team").length'), 1);
      }
      await target.evaluate("document.querySelector('#openBracketTool').click()");
      await target.wait('document.querySelector(".finals-cup")');
      await capture(target, 'bracket-' + size);
      assert.equal(await target.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'bracket fits screen');
      await target.evaluate(`document.querySelector('.playoff-bracket-layout').scrollLeft = 600;
        document.querySelector('.right-side [data-bracket-key]').click()`);
      assert.equal(await target.evaluate('Boolean(document.querySelector(".right-side .picked"))'), true);
      if (size === 'mobile') assert.ok(await target.evaluate('document.querySelector(".playoff-bracket-layout").scrollLeft > 0'));
      await target.evaluate(`document.querySelector('[data-view="futures"]').click()`);
      await target.wait('document.querySelectorAll(".race-mark").length === 3');
      // Check the generated URLs even when the browser falls back to initials offline.
      const markup = await target.evaluate('document.querySelector("#futuresGrid").dataset.markup');
      assert.match(markup, /cdn\.nba\.com\/headshots\/nba\/latest\/1040x760\/1643411\.png/);
      assert.match(markup, /espncdn\.com\/i\/headshots\/nba\/players\/full\/3945274\.png/);
      assert.match(await target.evaluate('document.querySelector("#futuresGrid").textContent'), /Showing saved rankings · 2026-12-01.*25 PPG/);
      assert.equal(await target.evaluate('document.querySelector("#futuresGrid time")'), null);
      assert.ok(await target.evaluate('document.querySelector(".race-mark").width >= 100'));
      await capture(target, 'awards-' + size);
      await target.evaluate(`document.querySelector('[data-view="freeAgentsView"]').click()`);
      await target.wait('Boolean(document.querySelector(".free-agent-player"))');
      await target.evaluate('document.querySelector(".free-agent-player").click()');
      await target.wait('document.querySelectorAll(".free-career table").length === 2');
      assert.deepEqual(await target.evaluate('Array.from(document.querySelectorAll(".free-career .salary"), el => el.textContent)'), ['$2,296,274','—','$3,634,153']);
      assert.ok(await target.evaluate('document.querySelector("#playerDialog").scrollWidth <= document.querySelector("#playerDialog").clientWidth'));
      await capture(target, 'career-' + size);
      await target.evaluate('document.querySelector("#closePlayerDialog").click()');
      await target.evaluate('document.querySelector("#searchButton").click()');
      await target.wait('document.activeElement.id === "globalSearchInput"');
      assert.equal(await target.evaluate('getComputedStyle(document.querySelector("#searchButton"), "::after").height'), '2px');
      await target.evaluate('document.querySelector("#closeSearch").click()');
      await target.evaluate(`document.querySelector('[data-view="scheduleView"]').click()`);
      await target.wait('document.querySelector(".schedule-game .watch-guide summary")');
      assert.match(await target.evaluate('document.querySelector(".schedule-context").textContent'), /Madison Square Garden.*Home team · New York Knicks/);
      await target.evaluate('document.querySelector(".watch-guide summary").click()');
      assert.equal(await target.evaluate('document.querySelectorAll(".watch-guide[open] a").length'), 3);
      assert.equal(await target.evaluate('document.querySelectorAll("#scheduleHub .holiday,#scheduleHub .phoenix,#scheduleHub .postseason").length'), 3);
      assert.deepEqual(await target.evaluate('Array.from(document.querySelectorAll("#scheduleHub .new-year"), el => el.textContent)'), ['New Year’s Eve', 'New Year’s Day']);
      assert.ok(await target.evaluate('document.documentElement.scrollWidth <= innerWidth'));
      await capture(target, 'schedule-' + size);
      await target.evaluate('document.querySelector(".schedule-game time").click()');
      await target.wait('document.querySelector("#matchupDialog[open] .matchup-venue")');
      await target.wait('Boolean(document.querySelector("#matchupDialog .matchup-history table"))');
      assert.match(await target.evaluate('document.querySelector(".meeting").textContent'), /SA 99.*NY 104/);
      assert.match(await target.evaluate('document.querySelector(".matchup-venue").innerText'), /Madison Square Garden\s+New York, NY\s+Home team · New York Knicks/);
      assert.ok(await target.evaluate('document.querySelector("#matchupDialog").scrollWidth <= document.querySelector("#matchupDialog").clientWidth'));
      await capture(target, 'matchup-' + size);
      await target.evaluate('document.querySelector("#matchupDialog .dialog-close").click()');
      assert.ok(await target.evaluate('document.activeElement.matches(".schedule-matchup")'));
      await target.evaluate('document.querySelectorAll(".schedule-matchup")[1].click()');
      await target.wait('Boolean(document.querySelector("#matchupDialog .new-year"))');
      await target.evaluate('document.querySelector("#matchupDialog .dialog-close").click()');
      await target.navigate(`${base}/#player/1234/Test%20Player`);
      await target.wait('document.querySelectorAll(".recent-points i").length === 5');
      await target.evaluate('document.querySelector(".personal-actions button").click()');
      assert.match(await target.evaluate('document.querySelector("#personalPlayers").innerText'), /Favorite players/);
      await capture(target, 'player-' + size);
      await target.evaluate('document.querySelector("[data-next-game]").click()');
      await target.wait('document.querySelector("#matchupDialog").open');
      await target.evaluate('document.querySelector("#matchupDialog .dialog-close").click()');
      await target.wait('Boolean(document.querySelector(".home-game .on-air"))');
      assert.match(await target.evaluate('document.querySelector(".home-game").textContent'), /OT · 1:23/);
      assert.equal(await target.evaluate('document.querySelectorAll(".home-game .won").length'), 1);
      await capture(target, 'home-' + size);
      await target.evaluate('document.querySelector(".home-game").click()');
      await target.wait('Boolean(document.querySelector("#matchupDialog[open] .meeting"))');
      await target.evaluate('document.querySelector("#matchupDialog .meeting").click()');
      await target.wait('document.activeElement.id === "gameCenter" && Boolean(document.querySelector(".recap"))');
      await target.evaluate('document.querySelector("[data-summary-tab=box]").click()');
      assert.equal(await target.evaluate('document.querySelectorAll(".box-table").length'), 2);
      assert.ok(await target.evaluate('document.querySelector("#leaders").offsetHeight < 500'));
      await target.evaluate('document.querySelectorAll(".score-card")[1].click()');
      await target.wait('document.activeElement.id === "gameCenter" && Boolean(document.querySelector(".recap"))');
      assert.match(await target.evaluate('document.querySelector("#gameCenter .game-context").textContent'), /Madison Square Garden · New York, NY/);
      await target.evaluate('document.querySelector(".game-lineups summary").click()');
      assert.match(await target.evaluate('document.querySelector(".game-lineups").innerText'), /Starters\s+Spurs Guard\s+Did not play\s+Spurs Forward/i);
      await target.evaluate('selected = games[0]; restoreScoreboard()');
      await target.wait('selected.id === "123457" && Boolean(document.querySelector(".game-lineups"))');
      await target.evaluate(`scoreInjuryReport = [{ abbreviation:selected.home, injuries:[
        {player:'Test Guard', status:'Out', headshot:'/courtside-mark.svg'},
        {player:'Test Forward', status:'Out', headshot:'data:image/png,invalid'}
      ]}]; renderScoreInjuries(); document.querySelector('#injuries').scrollIntoView()`);
      assert.equal(await target.evaluate('document.querySelectorAll("#injuries section:first-of-type li").length'), 0);
      await target.wait('document.querySelector("#injuries .injury-avatar img")?.naturalWidth > 0 && document.querySelectorAll("#injuries .injury-avatar img").length === 1');
      assert.equal(await target.evaluate('document.querySelector("#injuries li:last-child .injury-avatar").textContent'), 'TF');
      for (const offset of [-7,1]) {
        await target.evaluate(`document.querySelector('[data-game-days="${offset}"]').click()`);
        await target.wait('Boolean(document.querySelector("#scheduleView.active-view .schedule-game"))');
        assert.ok(await target.evaluate(`(() => {
          const date = new Date(); date.setDate(date.getDate() + ${offset});
          return document.querySelector('#scheduleStart').value === dateValue(date);
        })()`));
        await target.evaluate(`document.querySelector('#scheduleView [data-game-days="0"]').click()`);
        await target.wait('Boolean(document.querySelector("#scores.active-view .score-card"))');
      }
      await target.evaluate('document.querySelector(".brand-logo-link").click()');
      await target.wait('Boolean(document.querySelector("#homeView.active-view .won"))');
      await target.evaluate('document.querySelector(".home-game .won").click()');
      await target.wait('document.activeElement.id === "gameCenter" && Boolean(document.querySelector(".recap"))');
      await target.evaluate(`document.querySelector('[data-view="teamsView"]').click()`);
      await target.wait('Boolean(document.querySelector("#teamHero img.team-hero-mark"))');
      assert.ok(await target.evaluate('document.querySelector("#teamHero img.team-hero-mark").src.endsWith("/cle.png")'));
      await target.evaluate(`document.querySelector('[data-roster-mode="coaches"]').click()`);
      await target.wait('document.querySelector(".coach-profile img")?.naturalWidth > 0');
      assert.equal(await target.evaluate('document.querySelector(".roster-tools").offsetHeight'), 0);
      assert.match(await target.evaluate('document.querySelector(".coach-profile").textContent'), /18–11/);
      await capture(target, 'staff-' + size);
      if (size === 'desktop' && await target.evaluate('getComputedStyle(document.querySelector("#teamPicker")).appearance === "base-select"')) {
        const point = await target.evaluate('(() => {const r=document.querySelector("#teamPicker").getBoundingClientRect();return {x:r.x+10,y:r.y+10}})()');
        for (const type of ['mousePressed','mouseReleased']) await send('Input.dispatchMouseEvent',{type, ...point, button:'left',clickCount:1},target.sessionId);
        await target.wait('document.querySelector("#teamPicker").matches(":open")');
        await delay(230);
        await capture(target, 'team-picker');
        await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27},target.sessionId);
      }
      await target.evaluate(`document.querySelector('[data-roster-mode="players"]').click()`);
      await target.wait('Boolean(document.querySelector("#contractTeam"))');
      await target.evaluate(`document.querySelector('[data-payroll-team="CHI"]').click()`);
      await target.wait('document.querySelector("#contractContent").textContent.includes("CHI Player")');
      await target.evaluate(`document.querySelector('[data-view="standings"]').click();
        document.querySelector('[data-standing-team="west0"]').click()`);
      await target.wait('document.querySelector("#teamHero").textContent.includes("San Antonio Spurs")');
      assert.equal(await target.evaluate('document.querySelector("#contractTeam").value'), 'SAS');
      await target.wait('document.querySelector("#contractContent").textContent.includes("SAS Player")');
      assert.match(await target.evaluate('document.querySelector("#contractContent h3").textContent'), /SAS salary commitments/);
      await target.evaluate(`document.querySelector('[data-payroll-team="CHI"]').click();
        document.querySelector('[data-payroll-team="SAS"]').click()`);
      assert.equal(await target.evaluate('document.querySelector("#teamPicker").value'), 'west0');
      await target.wait('document.querySelector("#contractContent").textContent.includes("SAS Player")');
      await target.navigate(`${base}/?demo=1#fantasy`);
      await target.wait('document.querySelector("#impactBoard")?.textContent.includes("Alex Morgan")');
      assert.equal(await target.evaluate('document.querySelector("#impactDemo").hidden'), false);
      await target.evaluate(`(() => {
        const filter = document.querySelector('#impactStatus');
        filter.value = 'out';
        filter.dispatchEvent(new Event('change'));
      })()`);
      await target.wait('document.querySelector("#impactCount strong")?.textContent.startsWith("1 of 2")');
      assert.match(await target.evaluate('document.querySelector("#impactCount").textContent'), /1 out. Check your bench/);
      await target.evaluate('document.querySelector("#clearImpactFilters").click()');
      await target.wait('document.querySelector("#impactCount strong")?.textContent.startsWith("2 of 2")');
      assert.equal(await target.evaluate('document.querySelector("#impactBoard").textContent.includes("3 upcoming games")'), true);
      const neighborHeight = await target.evaluate('document.querySelectorAll(".impact-card")[1].offsetHeight');
      await target.evaluate('document.querySelector(".impact-replacements").click()');
      await target.wait('document.querySelectorAll("[data-candidate-compare]").length === 2');
      assert.equal(await target.evaluate('document.querySelectorAll(".impact-card")[1].offsetHeight'), neighborHeight);
      assert.ok(await target.evaluate('document.querySelector(".impact-result").clientHeight <= 360'));
      await target.evaluate('document.querySelector(".impact-replacements").click()');
      assert.equal(await target.evaluate('document.querySelector(".impact-result").hidden'), true);
      await target.evaluate('document.querySelector(".impact-replacements").click()');
      await target.wait('document.querySelectorAll("[data-candidate-compare]").length === 2');
      await target.evaluate('document.querySelectorAll("[data-candidate-compare]").forEach(button => button.click())');
      await target.evaluate('document.querySelector("#openComparison").click()');
      await target.wait('document.querySelector(".comparison-grid")?.children.length === 2');
      const comparison = await target.evaluate('document.querySelector(".comparison-grid").textContent');
      for (const expected of ['Jordan Reed', 'Casey Brooks', '81.9', '75.3', 'Fictional demo data']) assert.ok(comparison.includes(expected), expected);
      assert.equal(await target.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    }
    console.log('Sample-data demo verified on desktop and mobile with live feeds disabled');
    await owner.evaluate('document.querySelector("#fantasyHubButton").click()');
    await owner.wait('document.querySelector("#createLeague") && document.querySelector("#fantasyNotice").textContent.includes("saved on this server")');
    await capture(owner, 'fantasy-home');
    await owner.evaluate(`(() => { const form = document.querySelector('#createLeague'); form.elements.name.value = 'Browser Friends'; form.elements.teamName.value = 'Home Team'; form.elements.capacity.value = '2'; form.elements.draftSeconds.value = '120'; form.elements.rosterSize.value = '6'; form.elements.starters.value = '3'; form.requestSubmit(); })()`);
    await owner.wait('document.querySelector("#recoveryDialog").open');
    const recovery = await owner.evaluate('document.querySelector("#recoveryValue").value');
    const id = recovery.split('.')[0];
    await owner.evaluate('document.querySelector("#closeRecovery").click()');
    await friend.navigate(`${base}/fantasy.html#join=${id}`);
    await friend.wait(`document.querySelector('#joinLeague [name=code]')?.value === '${id}'`);
    await friend.evaluate(`document.querySelector('#joinLeague [name=teamName]').value = 'Home Team'; document.querySelector('#joinLeague').requestSubmit()`);
    await friend.wait('document.querySelector("#fantasyNotice").textContent.includes("already taken")');
    assert.equal(await friend.evaluate('document.querySelectorAll("#savedLeagues [data-open]").length'), 0);
    assert.equal(await friend.evaluate('JSON.parse(localStorage.getItem("courtsideFantasyTeams")).length'), 0);
    await friend.evaluate(`document.querySelector('#joinLeague [name=teamName]').value = 'Away Team'; document.querySelector('#joinLeague').requestSubmit()`);
    await friend.wait('document.querySelector("#recoveryDialog").open'); await friend.evaluate('document.querySelector("#closeRecovery").click()');
    await owner.wait('document.querySelector("#startDraft") && !document.querySelector("#startDraft").disabled');
    await owner.evaluate('document.querySelector("#startDraft").click()');
    await owner.wait('Boolean(document.querySelector("#autoPick"))');
    assert.ok(await owner.evaluate('document.querySelector(".fantasy-turn").textContent.includes("Pick deadline")'));
    await owner.evaluate('document.querySelector("[data-queue]").click()');
    await owner.wait('Boolean(document.querySelector("[data-unqueue]"))');
    for (let pick = 0; pick < 12; pick++) {
      await owner.wait(`document.querySelector('.fantasy-turn .eyebrow')?.textContent.includes('PICK ${pick + 1} OF') && !document.querySelector('#autoPick').disabled`);
      await owner.evaluate('document.querySelector("#autoPick").click()');
    }
    await owner.wait('Boolean(document.querySelector("#lineupForm"))');
    await owner.wait('document.querySelectorAll("#standings tbody tr").length === 2');
    assert.match(await owner.evaluate('document.querySelector("#standings").innerText'), /0 completed matchup weeks/);
    await send('Page.bringToFront', {}, friend.sessionId);
    await friend.wait('Boolean(document.querySelector("#lineupForm"))');
    await send('Page.bringToFront', {}, owner.sessionId);
    await owner.evaluate(`document.querySelectorAll('#lineupForm input').forEach((input, i) => input.checked = i >= 3); document.querySelector('#lineupForm').requestSubmit()`);
    await owner.wait('document.querySelector("#fantasyNotice").textContent.includes("Lineup saved")');
    await owner.evaluate('document.querySelector("#playerSearch").value = "Test Player 13"; document.querySelector("#playerSearch").dispatchEvent(new Event("input", {bubbles:true}))');
    assert.equal(await owner.evaluate('document.querySelectorAll("#playerPool [data-player]").length'), 1);
    await owner.evaluate(`document.querySelector('#dropPlayer').selectedIndex = 1; document.querySelector('#playerPool [data-player]').click()`);
    await owner.wait('document.querySelector("#lineupForm").textContent.includes("Test Player 13")');
    await owner.evaluate('document.querySelector("[data-ir]").click()');
    await owner.wait('Boolean(document.querySelector("[data-activate]"))');
    await owner.evaluate('document.querySelector("[data-activate]").click()');
    await owner.wait('!document.querySelector("[data-activate]")');
    await owner.evaluate('document.querySelector("#tradeForm").requestSubmit()');
    await send('Page.bringToFront', {}, friend.sessionId);
    await friend.wait(`Boolean(document.querySelector('[data-trade-action="acceptTrade"]'))`);
    await friend.evaluate(`document.querySelector('[data-trade-action="acceptTrade"]').click()`);
    await friend.wait('document.querySelector("#leagueContent").textContent.includes("accepted")');
    assert.equal(await friend.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'league screen fits mobile width');
    const recovered = await page(); await recovered.navigate(`${base}/fantasy.html`); await recovered.wait('document.querySelector("#fantasyNotice")?.textContent.includes("saved on this server")');
    await recovered.evaluate(`document.querySelector('#recoverTeam [name=recovery]').value = ${JSON.stringify(recovery)}; document.querySelector('#recoverTeam').requestSubmit()`);
    await recovered.wait('Boolean(document.querySelector("#lineupForm"))');
    assert.equal(await recovered.evaluate('document.querySelector("#lineupForm").textContent.includes("Test Player 13")'), true, 'recovered team sees persisted roster');
    await fs.mkdir(artifacts, { recursive: true });
    for (const [label, target] of [['desktop', owner], ['mobile', friend]]) {
      const screenshot = await send('Page.captureScreenshot', { format: 'png' }, target.sessionId);
      await fs.writeFile(path.join(artifacts, `fantasy-${label}.png`), Buffer.from(screenshot.data, 'base64'));
    }
    assert.deepEqual(errors, [], 'browser should have no runtime exceptions');
    await send('Browser.close');
    console.log('✓ Two-browser create/join, snake draft, draft queue/clock, daily lineup, add/drop, IR, trades, recovery, and mobile layout verified');
    console.log(`Screenshots: ${artifacts}`);
  } finally {
    socket?.close();
    if (browser && browser.exitCode === null) { browser.kill(); await delay(500); }
    await new Promise(resolve => server.close(resolve));
    assert.ok(path.resolve(temporary).startsWith(path.resolve(os.tmpdir()) + path.sep));
    await fs.rm(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
