import { PlanEvent, Product, Profile, RideInput, RidePlan } from '../types';
import { createId, roundTo } from '../utils/format';
import { calculateNutritionTargets } from './nutrition';

interface ProductStock {
  product: Product;
  remaining: number;
}

function chooseFuel(
  candidates: ProductStock[],
  desiredCarbs: number,
  minute: number,
  durationMin: number,
  caffeineSoFar: number,
  maxCaffeine: number,
): ProductStock | null {
  const available = candidates.filter(({ product, remaining }) => {
    if (remaining <= 0 || product.carbsG <= 0 || product.category === 'drink') return false;
    if (product.caffeineMg > 0 && minute < durationMin * 0.55) return false;
    return caffeineSoFar + product.caffeineMg <= maxCaffeine;
  });

  return (
    available.sort((a, b) => {
      const score = (entry: ProductStock) =>
        Math.abs(entry.product.carbsG - desiredCarbs) +
        (entry.product.favorite ? -4 : 0) +
        entry.product.pricePln * 0.12;
      return score(a) - score(b);
    })[0] ?? null
  );
}

export function buildRidePlan(input: RideInput, profile: Profile, products: Product[]): RidePlan {
  const targets = calculateNutritionTargets(input, profile);
  const events: PlanEvent[] = [];
  const stock = products.map((product) => ({ product, remaining: product.stock }));
  const intervalMin = input.durationMin >= 90 ? 20 : 30;
  const desiredCarbsPerSlot = (targets.carbsPerHourG * intervalMin) / 60;
  const desiredFluidPerSlot = roundTo((targets.fluidPerHourMl * intervalMin) / 60, 50);
  const maxSingleCaffeine = Math.min(profile.weightKg * 3, 200);
  let carbsPlanned = 0;
  let caffeinePlanned = 0;

  for (let minute = intervalMin; minute < input.durationMin; minute += intervalMin) {
    const remainingCarbs = Math.max(0, targets.totalCarbsG - carbsPlanned);
    const shouldFuel = targets.carbsPerHourG > 0 && remainingCarbs >= Math.max(8, desiredCarbsPerSlot * 0.4);
    let selected: ProductStock | null = null;

    if (shouldFuel) {
      selected = chooseFuel(
        stock,
        Math.min(remainingCarbs, desiredCarbsPerSlot * 2),
        minute,
        input.durationMin,
        caffeinePlanned,
        maxSingleCaffeine,
      );
      if (selected) {
        selected.remaining -= 1;
        carbsPlanned += selected.product.carbsG;
        caffeinePlanned += selected.product.caffeineMg;
      }
    }

    const product = selected?.product ?? null;
    const drinkText = `wypij ok. ${desiredFluidPerSlot} ml`;
    const fuelText = product ? `${product.name.toLowerCase()} i ${drinkText}` : drinkText;
    events.push({
      id: createId('event'),
      minute,
      type: product ? 'fuel' : 'drink',
      title: product ? `Zjedz: ${product.name}` : 'Czas się napić',
      detail: fuelText.charAt(0).toUpperCase() + fuelText.slice(1),
      productId: product?.id ?? null,
      carbsG: product?.carbsG ?? 0,
      fluidMl: desiredFluidPerSlot,
      sodiumMg: roundTo((targets.sodiumPerHourMg * intervalMin) / 60, 10),
      caffeineMg: product?.caffeineMg ?? 0,
    });
  }

  const availableCarbs = products.reduce((sum, product) => sum + product.carbsG * product.stock, 0);
  const availableFluid = products.reduce((sum, product) => sum + product.fluidMl * product.stock, 0);
  if (targets.totalCarbsG > 0 && availableCarbs < targets.totalCarbsG * 0.7) {
    targets.warnings.push('Zapas produktów nie pokrywa całego celu węglowodanów — uzupełnij magazyn.');
  }
  if (targets.totalFluidMl > 0 && availableFluid < targets.totalFluidMl * 0.9) {
    targets.warnings.push('Przygotowane bidony nie pokrywają celu płynów — zaplanuj uzupełnienie wody.');
  }

  return {
    id: createId('plan'),
    createdAt: new Date().toISOString(),
    status: 'planned',
    input,
    targets,
    events,
  };
}
