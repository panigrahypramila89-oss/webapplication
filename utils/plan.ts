export type Plan = {
  name: string;
  insurer: string;
  planId: string;
  cover: string;
  sumInsured: number;
  monthly: string;
  annualPremium: number;
  cashlessHospitals: string;
  claimsPaid: string;
  features: string[];
};

export type PlanComparison = {
  cheaper: Plan | null;
  /** Annual difference in rupees (always >= 0). */
  difference: number;
  /** Difference as a % of the dearer plan's annual premium. */
  percent: number;
  sameCover: boolean;
  verdict: string;
};

export const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export function comparePlans(a: Plan, b: Plan): PlanComparison {
  const diff = a.annualPremium - b.annualPremium;
  const cheaper = diff === 0 ? null : diff < 0 ? a : b;
  const difference = Math.abs(diff);
  const percent = (difference / Math.max(a.annualPremium, b.annualPremium)) * 100;
  return {
    cheaper,
    difference,
    percent,
    sameCover: a.sumInsured === b.sumInsured,
    verdict: cheaper
      ? `${cheaper.name} is cheaper by ${inr(difference)}/year (${percent.toFixed(1)}%)`
      : 'Both plans have the same starting premium',
  };
}

export function comparisonTable(a: Plan, b: Plan): string {
  const rows: [string, string, string][] = [
    ['Plan', a.name, b.name],
    ['Insurer', a.insurer, b.insurer],
    ['Cover amount', a.cover, b.cover],
    ['Starting at', a.monthly, b.monthly],
    ['Annual premium', inr(a.annualPremium), inr(b.annualPremium)],
    ['Claims paid in 3 months', a.claimsPaid, b.claimsPaid],
    ['Cashless hospitals', a.cashlessHospitals, b.cashlessHospitals],
  ];
  const w = [24, 34, 34];
  const line = (r: string[]) => r.map((c, i) => c.padEnd(w[i])).join(' | ');
  return [line(rows[0]), w.map((n) => '-'.repeat(n)).join('-|-'), ...rows.slice(1).map(line)].join('\n');
}
