import { test, expect } from '../fixtures/pages';
import { HealthInsurancePage } from '../pages/HealthInsurancePage';
import { FAMILY_OF_FOUR as family } from '../utils/family';

/**
 * Builds a family floater plan on policybazaar.com for a dummy family of four
 * (father 40, mother 33, sons 10 and 5) and checks that the form reaches the
 * "Save your progress" sign-in step.
 *
 * Only dummy data is used. A dummy full name is typed in, but no mobile number
 * is entered and the sign-in step is never submitted, so no lead or OTP is sent.
 */
test.describe('Family floater plan', { tag: '@family' }, () => {
  test(
    'family of four reaches the sign-in step',
    {
      tag: ['@smoke', '@health-insurance'],
      annotation: [
        { type: 'site', description: HealthInsurancePage.URL },
        {
          type: 'family',
          description: family.members.map((m) => `${m.label} (${m.relation}) ${m.age}y`).join(', '),
        },
        { type: 'note', description: 'Stops at "Save your progress"; no mobile number is entered or submitted' },
      ],
    },
    async ({ healthInsurancePage: healthPage, page }, testInfo) => {
      await test.step('Open the health insurance page and start "Compare now"', async () => {
        await healthPage.open();
        const a = await healthPage.planButton(0);
        await healthPage.addToCompare(a);
        const b = await healthPage.planButton(1);
        await healthPage.addToCompare(b);
        await healthPage.openCompareNow();
      });

      await test.step(`Select ${family.gender} buyer with Self, Spouse and 2 sons`, async () => {
        await healthPage.selectMembers(family);
        await testInfo.attach('members', { body: await page.screenshot(), contentType: 'image/png' });
        await healthPage.continueFromStep(1);
      });

      await test.step('Enter ages 40, 33, 10 and 5', async () => {
        await healthPage.fillAges(family.members);
        await page.waitForTimeout(400); // let the last drop-down's label animation finish before the screenshot
        await testInfo.attach('ages', { body: await page.screenshot(), contentType: 'image/png' });
        await healthPage.continueFromStep(2);
      });

      await test.step(`Pick ${family.city} as the city`, async () => {
        await healthPage.pickCity(family.city);
      });

      await test.step('The "Save your progress" sign-in step shows up', async () => {
        await healthPage.expectSignInStep();
        const signIn = healthPage.signInStep;
        await signIn.fullName.fill(family.fullName);
        await expect(signIn.fullName).toHaveValue(family.fullName);
        await expect(signIn.mobile).toHaveValue('');
        await testInfo.attach('sign-in-step', { body: await page.screenshot(), contentType: 'image/png' });
      });
    },
  );
});
