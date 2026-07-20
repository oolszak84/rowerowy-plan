import { describe, expect, it } from 'vitest';
import { DEMO_PRODUCTS, DEMO_PROFILE, demoRideInput } from '../data/demo';
import { buildRidePlan } from '../domain/planner';

describe('buildRidePlan', () => {
  it('tworzy uporządkowane przypomnienia mieszczące się w czasie jazdy', () => {
    const plan = buildRidePlan(demoRideInput(), DEMO_PROFILE, DEMO_PRODUCTS);
    expect(plan.events.length).toBeGreaterThan(5);
    expect(plan.events[0].minute).toBe(20);
    expect(plan.events.every((event) => event.minute < plan.input.durationMin)).toBe(true);
    expect(plan.events.every((event, index) => index === 0 || event.minute > plan.events[index - 1].minute)).toBe(true);
    const plannedCarbs = plan.events.reduce((sum, event) => sum + event.carbsG, 0);
    const largestServing = Math.max(...DEMO_PRODUCTS.map((product) => product.carbsG));
    expect(plannedCarbs).toBeLessThanOrEqual(plan.targets.totalCarbsG + largestServing);
  });

  it('nie wykorzystuje większej liczby porcji niż jest w magazynie', () => {
    const limited = DEMO_PRODUCTS.map((product) => ({ ...product, stock: product.category === 'gel' ? 1 : 0 }));
    const plan = buildRidePlan(demoRideInput(), DEMO_PROFILE, limited);
    const counts = new Map<string, number>();
    for (const event of plan.events) {
      if (event.productId) counts.set(event.productId, (counts.get(event.productId) ?? 0) + 1);
    }
    for (const product of limited) expect(counts.get(product.id) ?? 0).toBeLessThanOrEqual(product.stock);
  });

  it('ostrzega, gdy zapasy nie pokrywają celu', () => {
    const plan = buildRidePlan(demoRideInput(), DEMO_PROFILE, DEMO_PRODUCTS.map((product) => ({ ...product, stock: 0 })));
    expect(plan.targets.warnings.some((warning) => warning.includes('Zapas produktów'))).toBe(true);
    expect(plan.targets.warnings.some((warning) => warning.includes('bidony'))).toBe(true);
  });
});
