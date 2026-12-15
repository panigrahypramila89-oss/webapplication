import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';

// Posts a summary of the run to a Slack channel through an incoming webhook.
//
// Settings (environment variables):
//   SLACK_WEBHOOK_URL  the channel's incoming-webhook URL. If unset, nothing is sent.
//   SLACK_NOTIFY       "always" (default) or "failures" to post only when something failed.
//
// On GitHub Actions the message links to the run, where the HTML report is attached.

type Options = { title?: string };

// Annotations worth showing in Slack, in this order.
const SHOWN_ANNOTATIONS = ['result', 'warning'];

const ICON: Record<string, string> = {
  passed: '✅',
  failed: '❌',
  timedOut: '⏱️',
  interrupted: '⛔',
  skipped: '⏭️',
  flaky: '⚠️',
};

export default class SlackReporter implements Reporter {
  private readonly title: string;
  private readonly tests = new Map<TestCase, TestResult>();

  constructor(options: Options = {}) {
    this.title = options.title ?? 'Playwright tests';
  }

  printsToStdio() {
    return false;
  }

  onTestEnd(test: TestCase, result: TestResult) {
    // A retried test reports once per attempt; keep the last attempt.
    this.tests.set(test, result);
  }

  async onEnd(result: FullResult) {
    const webhook = process.env.SLACK_WEBHOOK_URL;
    if (!webhook) return;
    if (process.env.SLACK_NOTIFY === 'failures' && result.status === 'passed') return;

    try {
      const res = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.message(result)),
      });
      if (!res.ok) console.error(`Slack reporter: Slack answered ${res.status} ${await res.text()}`);
    } catch (error) {
      // A Slack outage must never fail the test run.
      console.error(`Slack reporter: could not post to Slack: ${(error as Error).message}`);
    }
  }

  private message(result: FullResult) {
    const cases = [...this.tests.keys()];
    const count = (outcome: string) => cases.filter((t) => t.outcome() === outcome).length;
    const passed = count('expected');
    const failed = count('unexpected');
    const flaky = count('flaky');
    const skipped = count('skipped');

    const ok = result.status === 'passed';
    const headline = `${ok ? '✅' : '❌'} ${this.title}: ${ok ? 'passed' : result.status}`;
    const totals = [
      `*${passed}* passed`,
      failed && `*${failed}* failed`,
      flaky && `*${flaky}* flaky`,
      skipped && `*${skipped}* skipped`,
      `in ${Math.round(result.duration / 1000)}s`,
    ]
      .filter(Boolean)
      .join('  ·  ');

    const lines = cases.map((test) => {
      const res = this.tests.get(test)!;
      const icon = test.outcome() === 'flaky' ? ICON.flaky : ICON[res.status] ?? '•';
      const details = SHOWN_ANNOTATIONS.flatMap((type) =>
        test.annotations.filter((a) => a.type === type && a.description).map((a) => `    ${type}: ${a.description}`),
      );
      const error = res.error?.message?.split('\n').find((l) => l.trim());
      if (test.outcome() === 'unexpected' && error) details.push(`    error: ${stripAnsi(error).slice(0, 300)}`);
      return [`${icon} ${test.titlePath().slice(3).join(' › ')}`, ...details].join('\n');
    });

    const blocks: object[] = [
      { type: 'header', text: { type: 'plain_text', text: headline.slice(0, 150) } },
      { type: 'section', text: { type: 'mrkdwn', text: totals } },
    ];
    // Slack limits one section to 3000 characters.
    if (lines.length) blocks.push({ type: 'section', text: { type: 'mrkdwn', text: lines.join('\n').slice(0, 2900) } });

    const runUrl = githubRunUrl();
    const context = [
      process.env.GITHUB_REPOSITORY,
      process.env.GITHUB_REF_NAME && `branch \`${process.env.GITHUB_REF_NAME}\``,
      process.env.GITHUB_SHA && `commit \`${process.env.GITHUB_SHA.slice(0, 7)}\``,
      runUrl && `<${runUrl}|Open the run and HTML report>`,
    ].filter(Boolean);
    if (context.length) blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: context.join('  ·  ') }] });

    // `text` is the fallback shown in notifications.
    return { text: `${headline} (${passed} passed, ${failed} failed)`, blocks };
  }
}

function githubRunUrl(): string | undefined {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  if (!GITHUB_SERVER_URL || !GITHUB_REPOSITORY || !GITHUB_RUN_ID) return undefined;
  return `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`;
}

function stripAnsi(text: string): string {
  return text.replace(/\u001b\[[0-9;]*m/g, '');
}
