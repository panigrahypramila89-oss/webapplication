// Posts a short message to Slack from GitHub Actions.
//
//   node scripts/slack-notify.mjs start    "run started" message
//   node scripts/slack-notify.mjs finish   result + link to the Playwright report
//
// Environment:
//   SLACK_WEBHOOK_URL  incoming-webhook URL. If unset, nothing is sent.
//   RUN_TITLE          what started the run: commit message, PR title or manual name
//   REPORT_URL         where the HTML report was published (finish only)
//   TEST_OUTCOME       success | failure | cancelled | skipped (finish only)
//   RESULTS_FILE       Playwright JSON results (finish only)
// plus the GITHUB_* variables Actions sets on every run.

import { existsSync, readFileSync } from 'node:fs';

const phase = process.argv[2];
const env = process.env;

if (!env.SLACK_WEBHOOK_URL) {
  console.log('SLACK_WEBHOOK_URL is not set; no Slack message sent.');
  process.exit(0);
}

const runUrl = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;
const runName = `${env.GITHUB_WORKFLOW} #${env.GITHUB_RUN_NUMBER}`;
const title = (env.RUN_TITLE ?? '').split('\n')[0].trim();
const branch = env.GITHUB_HEAD_REF || env.GITHUB_REF_NAME;
const by = `${branch} · by ${env.GITHUB_ACTOR}`;

const text = phase === 'start' ? await startMessage() : await finishMessage();
await post(text);

async function startMessage() {
  return [`🚀 *${runName} started*${title ? ` — ${title}` : ''}`, `${by} · <${runUrl}|Watch live>`].join('\n');
}

async function finishMessage() {
  const outcome = env.TEST_OUTCOME;
  const stats = readStats();
  const icon = outcome === 'success' ? '✅' : outcome === 'cancelled' ? '⛔' : '❌';
  const word = outcome === 'success' ? 'passed' : outcome === 'cancelled' ? 'was cancelled' : 'failed';

  let counts = 'no tests ran';
  if (stats) {
    counts = [
      `${stats.expected} passed`,
      stats.unexpected && `${stats.unexpected} failed`,
      stats.flaky && `${stats.flaky} flaky`,
      stats.skipped && `${stats.skipped} skipped`,
    ]
      .filter(Boolean)
      .join(', ');
    counts += ` in ${Math.round(stats.duration / 1000)}s`;
  }

  const links = [];
  if (env.REPORT_URL && (await waitUntilLive(env.REPORT_URL))) links.push(`<${env.REPORT_URL}|Open Playwright report>`);
  links.push(`<${runUrl}|Run log>`);

  return [`${icon} *${runName} ${word}*${title ? ` — ${title}` : ''}`, `${counts} · ${by}`, links.join(' · ')].join('\n');
}

function readStats() {
  const file = env.RESULTS_FILE;
  if (!file || !existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, 'utf8')).stats;
  } catch {
    return undefined;
  }
}

// GitHub Pages takes a minute or so to publish; don't send a link that 404s.
async function waitUntilLive(url, timeoutMs = 4 * 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(url, { method: 'HEAD' })).ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 10_000));
  }
  console.log(`Report not live at ${url} after ${timeoutMs / 1000}s; leaving the link out.`);
  return false;
}

async function post(message) {
  try {
    const res = await fetch(env.SLACK_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: message }),
    });
    if (!res.ok) console.log(`Slack answered ${res.status}: ${await res.text()}`);
  } catch (error) {
    // A Slack problem must never fail the workflow.
    console.log(`Could not reach Slack: ${error.message}`);
  }
}
