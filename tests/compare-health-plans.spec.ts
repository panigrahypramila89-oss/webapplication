import { test, expect } from '../fixtures/pages';
import { HealthInsurancePage } from '../pages/HealthInsurancePage';
import { comparePlans, comparisonTable, inr, type Plan } from '../utils/plan';

/**
 * Compares two health insurance plans on policybazaar.com.
 *
 * Pick the plans with env vars (plan name as shown on the card, case-insensitive):
 *   PLAN_A="Super Star Value" PLAN_B="Care Supreme - Value" npx playwright test
 * With no env vars, the first two plans on the "Individual" tab are used.
 *
 * Prices are the public "Starting at" prices on the plan cards. The test stops
 * at the form "Compare now" opens and never enters any personal details.
 */

const PLAN_A = process.env.PLAN_A ?? 0;
const PLAN_B = process.env.PLAN_B ?? 1;

test.describe('Health insurance plan comparison', { tag: '@pricing' }, () => {
  test(
    'compare two health insurance plans on policybazaar',
    {
      tag: ['@smoke', '@health-insurance'],
      annotation: [
        { type: 'site', description: HealthInsurancePage.URL },
        { type: 'scope', description: 'Public "Starting at" prices from the plan cards, not a personalised quote' },
        { type: 'note', description: 'Stops at the "Compare now" form; no personal details are entered' },
      ],
    },
    async ({ healthInsurancePage: healthPage, page }, testInfo) => {
      let planA!: Awaited<ReturnType<HealthInsurancePage['getPlan']>>;
      let planB!: typeof planA;

      await test.step('Open the health insurance page', async () => {
        await healthPage.open();
      });

      await test.step('Pick two plans and read their prices', async () => {
        planA = await healthPage.getPlan(PLAN_A);
        planB = await healthPage.getPlan(PLAN_B);
        expect(planA.details.planId, 'pick two different plans').not.toBe(planB.details.planId);
      });

      const a: Plan = planA.details;
      const b: Plan = planB.details;
      testInfo.annotations.push(
        { type: 'plan A', description: `${a.name} (${a.insurer}) – ${a.monthly}, ${inr(a.annualPremium)}/year` },
        { type: 'plan B', description: `${b.name} (${b.insurer}) – ${b.monthly}, ${inr(b.annualPremium)}/year` },
      );

      await test.step('Add both plans to compare', async () => {
        await healthPage.addToCompare(planA.button);
        await healthPage.addToCompare(planB.button);
        await healthPage.expectComparedPlans([a.name, b.name]);
        await testInfo.attach('compare-bar', { body: await page.screenshot(), contentType: 'image/png' });
      });

      await test.step('Compare prices side by side', async () => {
        const result = comparePlans(a, b);
        console.log(`\n${comparisonTable(a, b)}\n\n${result.verdict}.`);
        for (const p of [a, b]) console.log(`\n${p.name} features:\n  - ${p.features.join('\n  - ')}`);

        testInfo.annotations.push({ type: 'result', description: result.verdict });
        if (!result.sameCover) {
          testInfo.annotations.push({ type: 'warning', description: 'Cover amounts differ; prices are not like-for-like' });
        }
        await testInfo.attach('comparison.json', {
          body: JSON.stringify({ planA: a, planB: b, cheaper: result.cheaper?.name ?? 'same' }, null, 2),
          contentType: 'application/json',
        });

        for (const p of [a, b]) {
          expect(p.annualPremium, `${p.name} annual premium`).toBeGreaterThan(0);
          expect(p.monthly, `${p.name} monthly price`).toMatch(/₹[\d,]+\/month/);
        }
      });

      await test.step('Open "Compare now" and stop at the details form', async () => {
        await healthPage.openCompareNow();
        await testInfo.attach('compare-now-form', { body: await page.screenshot(), contentType: 'image/png' });
      });
    },
  );
});
