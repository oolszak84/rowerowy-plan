import { describe, expect, it } from 'vitest';
import { DEMO_PROFILE } from '../data/demo';
import { calculateNutritionTargets } from '../domain/nutrition';
import { RideInput } from '../types';

function ride(overrides: Partial<RideInput> = {}): RideInput {
  return {
    title: 'Test',
    distanceKm: 80,
    durationMin: 180,
    elevationM: 800,
    averagePowerW: 180,
    temperatureC: 20,
    intensity: 'tempo',
    startAt: new Date('2026-07-20T08:00:00Z').toISOString(),
    ...overrides,
  };
}

describe('calculateNutritionTargets', () => {
  it('nie zaleca jedzenia podczas krótkiej spokojnej jazdy', () => {
    const result = calculateNutritionTargets(ride({ durationMin: 45, intensity: 'easy' }), DEMO_PROFILE);
    expect(result.carbsPerHourG).toBe(0);
    expect(result.totalCarbsG).toBe(0);
  });

  it('nie przekracza zapisanej tolerancji węglowodanów', () => {
    const result = calculateNutritionTargets(
      ride({ durationMin: 300, intensity: 'hard' }),
      { ...DEMO_PROFILE, carbToleranceGPerHour: 55 },
    );
    expect(result.carbsPerHourG).toBeLessThanOrEqual(55);
    expect(result.carbsPerHourG).toBeGreaterThanOrEqual(45);
  });

  it('zwiększa szacowanie płynów w upale, ale zachowuje bezpieczny limit', () => {
    const cool = calculateNutritionTargets(ride({ temperatureC: 12 }), DEMO_PROFILE);
    const hot = calculateNutritionTargets(ride({ temperatureC: 35 }), DEMO_PROFILE);
    expect(hot.fluidPerHourMl).toBeGreaterThan(cool.fluidPerHourMl);
    expect(hot.fluidPerHourMl).toBeLessThanOrEqual(900);
  });

  it('liczy energię z pracy mechanicznej, gdy podano moc', () => {
    const result = calculateNutritionTargets(ride({ averagePowerW: 200, durationMin: 60 }), DEMO_PROFILE);
    expect(result.estimatedEnergyKcal).toBeGreaterThan(700);
    expect(result.estimatedEnergyKcal).toBeLessThan(900);
    expect(result.confidence).toBe('medium');
  });
});
