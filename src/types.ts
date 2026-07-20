export type Intensity = 'easy' | 'tempo' | 'hard';

export type ProductCategory = 'gel' | 'drink' | 'bar' | 'food' | 'water';

export type Confidence = 'high' | 'medium' | 'low';

export interface Profile {
  id: string;
  name: string;
  weightKg: number;
  ftpW: number | null;
  maxHeartRate: number | null;
  carbToleranceGPerHour: number;
  sweatRateMlPerHour: number | null;
  sweatSodiumMgPerLiter: number | null;
  wheelCircumferenceMm: number;
  speechEnabled: boolean;
  notificationsEnabled: boolean;
  adultHealthyUserConfirmed: boolean;
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  servingLabel: string;
  carbsG: number;
  fluidMl: number;
  sodiumMg: number;
  caffeineMg: number;
  pricePln: number;
  stock: number;
  favorite: boolean;
}

export interface RideInput {
  title: string;
  distanceKm: number;
  durationMin: number;
  elevationM: number;
  averagePowerW: number | null;
  temperatureC: number;
  intensity: Intensity;
  startAt: string;
  routeName?: string;
}

export interface NutritionTargets {
  carbsPerHourG: number;
  fluidPerHourMl: number;
  sodiumPerHourMg: number;
  totalCarbsG: number;
  totalFluidMl: number;
  totalSodiumMg: number;
  estimatedEnergyKcal: number;
  preRideCarbsG: [number, number];
  recoveryCarbsG: [number, number];
  recoveryProteinG: [number, number];
  confidence: Confidence;
  explanation: string[];
  warnings: string[];
}

export type PlanEventType = 'fuel' | 'drink' | 'checkpoint';

export interface PlanEvent {
  id: string;
  minute: number;
  type: PlanEventType;
  title: string;
  detail: string;
  productId: string | null;
  carbsG: number;
  fluidMl: number;
  sodiumMg: number;
  caffeineMg: number;
}

export type PlanStatus = 'planned' | 'active' | 'completed' | 'cancelled';

export interface RidePlan {
  id: string;
  createdAt: string;
  status: PlanStatus;
  input: RideInput;
  targets: NutritionTargets;
  events: PlanEvent[];
}

export interface ConsumptionLog {
  id: string;
  eventId: string;
  productId: string | null;
  plannedMinute: number;
  recordedAt: string;
  status: 'consumed' | 'skipped';
  carbsG: number;
  fluidMl: number;
  sodiumMg: number;
  caffeineMg: number;
}

export interface LocationPoint {
  sessionId: string;
  timestamp: number;
  latitude: number;
  longitude: number;
  altitude: number | null;
  accuracy: number | null;
  speedMps: number | null;
}

export interface SensorReadings {
  heartRate: number | null;
  power: number | null;
  cadence: number | null;
  speedKph: number | null;
  updatedAt: number | null;
}

export interface SavedSensor {
  id: string;
  name: string;
  kinds: Array<'heartRate' | 'power' | 'cadence' | 'speed'>;
}

export type SessionStatus = 'recording' | 'paused' | 'completed';

export interface RideSession {
  id: string;
  planId: string;
  title: string;
  startedAt: string;
  endedAt: string | null;
  pausedAt: string | null;
  pausedSeconds: number;
  status: SessionStatus;
  consumption: ConsumptionLog[];
  alertedEventIds: string[];
  distanceM: number;
  ascentM: number;
  elapsedSeconds: number;
  averageSpeedKph: number;
  averageHeartRate: number | null;
  averagePowerW: number | null;
  gpsEnabled: boolean;
  note: string;
}

export interface RideMetrics {
  distanceM: number;
  ascentM: number;
  movingSeconds: number;
  averageSpeedKph: number;
  currentSpeedKph: number;
  accuracyM: number | null;
}

export interface GpxSummary {
  name: string;
  distanceKm: number;
  elevationGainM: number;
  points: number;
}

export interface DiscoveredSensor {
  id: string;
  name: string;
  rssi: number | null;
  connecting: boolean;
  connected: boolean;
}

export type AppTab = 'home' | 'plan' | 'ride' | 'products' | 'more';
