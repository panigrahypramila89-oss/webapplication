import path from 'node:path';
import { defineConfig } from '@playwright/test';

// Chrome is pinned to one exact version so tests don't change when the
// system Chrome updates. To move to a new version, change CHROME_VERSION and run
//   npm run install:chrome
export const CHROME_VERSION = '158.0.8127.109';

// Where `npm run install:chrome` puts Chrome for Testing on each platform.
function pinnedChromePath(): string {
  const v = CHROME_VERSION;
  const mac = 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
  const paths: Record<string, string> = {
    'darwin-arm64': `mac_arm-${v}/chrome-mac-arm64/${mac}`,
    'darwin-x64': `mac-${v}/chrome-mac-x64/${mac}`,
    'linux-x64': `linux-${v}/chrome-linux64/chrome`,
    'win32-x64': `win64-${v}/chrome-win64/chrome.exe`,
  };
  const rel = paths[`${process.platform}-${process.arch}`];
  if (!rel) throw new Error(`No pinned Chrome for ${process.platform}-${process.arch}; set CHROME_PATH`);
  return path.join(__dirname, '.browsers/chrome', rel);
}

const isCI = !!process.env.CI;

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  retries: isCI ? 1 : 0,
  forbidOnly: isCI,
  // Local runs: list in the terminal + HTML report.
  // CI runs: `github` turns failures into annotations on the commit / pull request,
  // `list` keeps a readable log, `html` is uploaded as an artifact, and `junit`
  // gives an XML file any CI system can read.
  // Both: the Slack reporter posts a summary when SLACK_WEBHOOK_URL is set, and
  // does nothing otherwise.
  reporter: isCI
    ? [
        ['github'],
        ['list'],
        ['html', { open: 'never' }],
        ['junit', { outputFile: 'test-results/junit.xml' }],
        ['./reporters/slack-reporter.ts', { title: 'Health insurance tests' }],
      ]
    : [['list'], ['html', { open: 'never' }], ['./reporters/slack-reporter.ts', { title: 'Health insurance tests' }]],
  use: {
    // Headless by default; pass --headed on the command line to watch the browser.
    headless: true,
    // Headless Chrome reports itself as "HeadlessChrome", which policybazaar.com
    // blocks, so send a normal desktop Chrome user agent with the pinned version.
    userAgent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_VERSION.split('.')[0]}.0.0.0 Safari/537.36`,
    viewport: { width: 1366, height: 900 },
    launchOptions: {
      // CHROME_PATH overrides the pinned browser, e.g. on another machine.
      executablePath: process.env.CHROME_PATH ?? pinnedChromePath(),
      args: ['--disable-blink-features=AutomationControlled'],
    },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
