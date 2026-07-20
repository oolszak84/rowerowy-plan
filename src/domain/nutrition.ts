import { NutritionTargets, Profile, RideInput } from '../types';
import { clamp, roundTo } from '../utils/format';

const intensityFactor = {
  easy: 0.6,
  tempo: 0.72,
  hard: 0.84,
} as const;

function estimateCarbsPerHour(input: RideInput, profile: Profile): number {
  const hours = input.durationMin / 60;
  if (input.durationMin <= 60) return input.intensity === 'hard' ? 20 : 0;

  let lower = 30;
  let upper = 60;
  if (hours >= 2.5 && hours < 3) {
    lower = 45;
    upper = 75;
  } else if (hours >= 3) {
    lower = 60;
    upper = 90;
  }

  const factor = intensityFactor[input.intensity];
  const position = clamp((factor - 0.55) / 0.35, 0, 1);
  const recommendation = lower + (upper - lower) * position;
  return roundTo(Math.min(recommendation, profile.carbToleranceGPerHour, 90), 5);
}

function estimateFluidPerHour(input: RideInput, profile: Profile): number {
  if (profile.sweatRateMlPerHour !== null) {
    return roundTo(clamp(profile.sweatRateMlPerHour, 300, 1000), 50);
  }

  const heatAdjustment = Math.max(0, input.temperatureC - 15) * 16;
  const effortAdjustment = input.intensity === 'hard' ? 120 : input.intensity === 'tempo' ? 60 : 0;
  return roundTo(clamp(450 + heatAdjustment + effortAdjustment, 400, 900), 50);
}

function estimateEnergy(input: RideInput, profile: Profile): number {
  const seconds = input.durationMin * 60;
  if (input.averagePowerW !== null && input.averagePowerW > 0) {
    const mechanicalWorkKj = (input.averagePowerW * seconds) / 1000;
    return roundTo(mechanicalWorkKj / (4.184 * 0.22), 10);
  }

  const mets = input.intensity === 'hard' ? 12 : input.intensity === 'tempo' ? 10 : 8;
  const kcalPerMinute = (mets * 3.5 * profile.weightKg) / 200;
  return roundTo(kcalPerMinute * input.durationMin, 10);
}

export function calculateNutritionTargets(input: RideInput, profile: Profile): NutritionTargets {
  const hours = input.durationMin / 60;
  const carbsPerHourG = estimateCarbsPerHour(input, profile);
  const fluidPerHourMl = estimateFluidPerHour(input, profile);
  const sodiumConcentration = profile.sweatSodiumMgPerLiter ?? 600;
  const sodiumPerHourMg = roundTo(clamp((fluidPerHourMl / 1000) * sodiumConcentration, 200, 900), 50);
  const totalCarbsG = roundTo(carbsPerHourG * hours, 5);
  const totalFluidMl = roundTo(fluidPerHourMl * hours, 50);
  const totalSodiumMg = roundTo(sodiumPerHourMg * hours, 50);
  const confidence = input.averagePowerW && profile.sweatRateMlPerHour ? 'high' : input.averagePowerW ? 'medium' : 'low';

  const explanation = [
    `Węglowodany: ${carbsPerHourG} g/h, z uwzględnieniem czasu, intensywności i Twojej tolerancji.`,
    profile.sweatRateMlPerHour
      ? `Płyny oparto na zapisanym tempie pocenia: ${profile.sweatRateMlPerHour} ml/h.`
      : `Płyny oszacowano z temperatury i intensywności; po teście potliwości wynik będzie dokładniejszy.`,
    profile.sweatSodiumMgPerLiter
      ? `Sód policzono z Twojego stężenia potu: ${profile.sweatSodiumMgPerLiter} mg/l.`
      : 'Sód policzono z bezpiecznego ustawienia początkowego 600 mg/l potu.',
  ];

  const warnings: string[] = [];
  if (input.temperatureC >= 28) warnings.push('Wysoka temperatura: zacznij spokojniej i obserwuj objawy przegrzania.');
  if (!profile.adultHealthyUserConfirmed) warnings.push('Zalecenia wymagają potwierdzenia, że korzysta z nich zdrowa osoba pełnoletnia.');
  if (carbsPerHourG >= 75) warnings.push('Taką ilość węglowodanów warto wcześniej przećwiczyć na treningach.');
  if (input.durationMin >= 240) warnings.push('Długa jazda: zaplanuj punkt uzupełnienia płynów i jedzenia.');

  return {
    carbsPerHourG,
    fluidPerHourMl,
    sodiumPerHourMg,
    totalCarbsG,
    totalFluidMl,
    totalSodiumMg,
    estimatedEnergyKcal: estimateEnergy(input, profile),
    preRideCarbsG: [roundTo(profile.weightKg, 5), roundTo(profile.weightKg * 2, 5)],
    recoveryCarbsG: [roundTo(profile.weightKg, 5), roundTo(profile.weightKg * 1.2, 5)],
    recoveryProteinG: [roundTo(profile.weightKg * 0.25, 5), roundTo(profile.weightKg * 0.3, 5)],
    confidence,
    explanation,
    warnings,
  };
}
