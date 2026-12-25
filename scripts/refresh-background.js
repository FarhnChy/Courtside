async function refresh({ COURTSIDE_BASE_URL: base, CRON_SECRET: secret }, request = fetch) {
  if (!base || !secret) throw new Error('Configure COURTSIDE_BASE_URL and CRON_SECRET before running background refresh.');
  const url = new URL('/api/jobs/refresh', base);
  if (url.protocol !== 'https:') throw new Error('COURTSIDE_BASE_URL must use HTTPS.');
  const response = await request(url, { method: 'POST', headers: { Authorization: `Bearer ${secret}` }, redirect: 'error', signal: AbortSignal.timeout(240000) });
  if (!response.ok) throw new Error(`Background refresh returned HTTP ${response.status}.`);
  const result = await response.json();
  if (result?.skipped === true) return 'Background refresh skipped because another refresh is running.';
  if (!Number.isInteger(result?.updated) || !Number.isInteger(result.registered) ||
      !Array.isArray(result.errors) || result.errors.length) throw new Error('Unexpected or incomplete refresh result.');
  return `Courtside background refresh completed. Updated ${result.updated} of ${result.registered} registered leagues.`;
}
if (require.main === module) refresh(process.env).then(console.log).catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { refresh };
