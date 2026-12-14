import { test as base } from '@playwright/test';
import { HealthInsurancePage } from '../pages/HealthInsurancePage';

type Pages = {
  healthInsurancePage: HealthInsurancePage;
};

export const test = base.extend<Pages>({
  healthInsurancePage: async ({ page }, use) => {
    await use(new HealthInsurancePage(page));
  },
});

export { expect } from '@playwright/test';
