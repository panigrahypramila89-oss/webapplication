import { expect, type Locator, type Page } from '@playwright/test';
import type { Plan } from '../utils/plan';
import type { Family, Member, Relation } from '../utils/family';

/**
 * Page object for https://www.policybazaar.com/health-insurance/
 * Covers the plan cards, the sticky "Add to compare" bar and the
 * details form that "Compare now" opens.
 */
export class HealthInsurancePage {
  static readonly URL = 'https://www.policybazaar.com/health-insurance/';

  readonly page: Page;
  readonly seeOtherInsurers: Locator;
  readonly addToCompareButtons: Locator;
  readonly compareBar: Locator;
  readonly comparedPlanNames: Locator;
  readonly compareNowButton: Locator;
  readonly detailsForm: Locator;
  readonly detailsFormHeading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.seeOtherInsurers = page.getByText(/See plans from other insurers/i).filter({ visible: true });
    this.addToCompareButtons = page.locator('button.add-to-compare-button').filter({ visible: true });
    this.compareBar = page.locator('.add-to-compare-widget');
    this.comparedPlanNames = this.compareBar.locator('.insurer.added .name');
    this.compareNowButton = this.compareBar.getByRole('button', { name: /Compare now/i });
    this.detailsForm = page.locator('#health_bu_popup');
    this.detailsFormHeading = this.detailsForm.getByText(/Select members you want to insure/i);
  }

  async open() {
    await this.page.goto(HealthInsurancePage.URL, { waitUntil: 'domcontentloaded' });
    await expect(this.page).toHaveTitle(/Health Insurance/i);
  }

  /** Only the first insurers are fully shown; the rest sit under a fade until expanded. */
  async showAllInsurers() {
    if (await this.seeOtherInsurers.count()) {
      await this.seeOtherInsurers.first().click();
      await this.page.waitForTimeout(500);
    }
    await expect(this.addToCompareButtons.first()).toBeVisible();
  }

  /** Names of every plan card that can be added to compare. */
  async visiblePlanNames(): Promise<string[]> {
    await this.showAllInsurers();
    return this.addToCompareButtons.evaluateAll((buttons) =>
      buttons.map((b) => (b.closest('.card-content')?.querySelector('.plan-name')?.textContent ?? '').trim()),
    );
  }

  /**
   * The "Add to compare" button of a plan card.
   * @param plan plan name as shown on the card (case- and punctuation-insensitive),
   *             or a 0-based index into the visible cards.
   */
  async planButton(plan: string | number): Promise<Locator> {
    const names = await this.visiblePlanNames();
    if (typeof plan === 'number') {
      expect(plan, `only ${names.length} plans are shown`).toBeLessThan(names.length);
      return this.addToCompareButtons.nth(plan);
    }
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const index = names.findIndex((n) => norm(n) === norm(plan));
    if (index === -1) throw new Error(`Plan "${plan}" not found. Visible plans: ${names.join(', ')}`);
    return this.addToCompareButtons.nth(index);
  }

  /** Reads a plan card's details and prices. */
  async readPlan(button: Locator): Promise<Plan> {
    return button.evaluate((b) => {
      const card = b.closest('.card-content')!;
      const text = (sel: string, root: ParentNode = card) =>
        (root.querySelector(sel)?.textContent ?? '').replace(/\s+/g, ' ').trim();
      const values = [...card.querySelectorAll('.cover-price .label-value')].map((lv) => ({
        label: text('.label', lv).toLowerCase(),
        value: text('.value', lv),
      }));
      const valueOf = (label: string) => values.find((v) => v.label === label)?.value ?? '';
      return {
        name: text('.plan-name'),
        insurer: b.getAttribute('data-supplier') ?? '',
        planId: b.getAttribute('data-planid') ?? '',
        cover: valueOf('cover amount'),
        sumInsured: Number(b.getAttribute('data-si') ?? 0),
        monthly: valueOf('starting at'),
        annualPremium: Number(b.getAttribute('data-premium') ?? 0),
        cashlessHospitals: text('.cashless-hospitals'),
        claimsPaid: text('.claim-settlement span', b.closest('.card') ?? card),
        features: [card.querySelector('.topPlanFeatures'), ...card.querySelectorAll('.planFeatures p')]
          .filter(Boolean)
          .map((el) => (el!.textContent ?? '').replace(/\s+/g, ' ').trim()),
      };
    });
  }

  /** Finds a plan card and returns its button together with the plan's details. */
  async getPlan(plan: string | number): Promise<{ button: Locator; details: Plan }> {
    const button = await this.planButton(plan);
    return { button, details: await this.readPlan(button) };
  }

  async addToCompare(button: Locator) {
    // The sticky compare bar at the bottom can cover the button, so centre it first.
    await button.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await button.click();
    await expect(button).toHaveText(/Added to compare/i);
  }

  async expectComparedPlans(names: string[]) {
    await expect(this.comparedPlanNames).toHaveCount(names.length);
    await expect(this.comparedPlanNames).toHaveText(names);
  }

  /** Clicks "Compare now". It opens the details form; nothing is filled in. */
  async openCompareNow() {
    await this.compareNowButton.click();
    await expect(this.detailsFormHeading).toBeVisible();
  }

  // ---- Details form ("Compare now" drawer), steps 1-4 ----

  /** Step 1: gender of the buyer and who is insured. Repeated relations (e.g. two sons) use the "+" counter. */
  async selectMembers(family: Family) {
    const form = this.detailsForm;
    await form.locator(`label[for="${family.gender.toLowerCase()}"]`).click();

    const counts = new Map<Relation, number>();
    for (const m of family.members) counts.set(m.relation, (counts.get(m.relation) ?? 0) + 1);

    for (const [relation, count] of counts) {
      const id = relation.toLowerCase();
      await form.locator(`label[data-id="${id}"]`).click();
      await expect(form.locator(`#${id}`)).toBeChecked();
      if (count > 1) {
        const row = form.locator('li.form-group', { has: this.page.locator(`#${id}`) });
        for (let i = 1; i < count; i++) await row.locator('.plus').click();
        await expect(row.locator('.addmore input')).toHaveValue(String(count));
      }
    }
  }

  /** Clicks "Continue" on step 1 (members) or step 2 (ages). */
  async continueFromStep(step: 1 | 2) {
    await this.detailsForm.locator(`.btnHealthStep${step}`).click();
  }

  /** Step 2: one age drop-down per member, in the order the members were added. */
  async fillAges(members: Member[]) {
    const step = this.detailsForm.locator('#step_2');
    await expect(step).toBeVisible();
    await expect(step.locator('select[name="member_age"]')).toHaveCount(members.length);

    const seen = new Map<Relation, number>();
    for (const m of members) {
      const nth = seen.get(m.relation) ?? 0;
      seen.set(m.relation, nth + 1);
      const select = step.locator(`li.fieldWrapper.${m.relation} select[name="member_age"]`).nth(nth);
      await select.selectOption(String(m.age));
      await expect(select).toHaveValue(String(m.age));
    }
  }

  /** Step 3: picks one of the "Popular Cities". Picking a city moves on by itself. */
  async pickCity(city: string) {
    const step = this.detailsForm.locator('#step_3');
    await expect(step).toBeVisible();
    await step.locator('.dis_popular_city label', { hasText: new RegExp(`^\\s*${city}\\s*$`) }).click();
    if (await step.isVisible()) await step.locator('#btnHealthStep3').click();
  }

  /** Step 4, "Save your progress": the sign-in step that asks for name and mobile number. */
  get signInStep() {
    const step = this.detailsForm.locator('#step_4');
    return {
      step,
      heading: this.detailsForm.getByText(/Save your progress/i).first(),
      fullName: step.locator('input.txtName'),
      mobile: step.locator('input.mobNumber'),
      continueButton: step.locator('#btnHealthStep4'),
    };
  }

  async expectSignInStep() {
    const s = this.signInStep;
    await expect(s.step).toBeVisible();
    await expect(s.heading).toBeVisible();
    await expect(s.fullName).toBeVisible();
    await expect(s.mobile).toBeVisible();
    await expect(s.continueButton).toBeVisible();
  }
}
