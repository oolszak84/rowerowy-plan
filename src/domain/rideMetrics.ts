import { LocationPoint, RideMetrics } from '../types';

const EARTH_RADIUS_M = 6_371_000;

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function haversineMeters(a: LocationPoint, b: LocationPoint): number {
  const deltaLat = toRadians(b.latitude - a.latitude);
  const deltaLon = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const h =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function calculateRideMetrics(points: LocationPoint[]): RideMetrics {
  if (points.length === 0) {
    return {
      distanceM: 0,
      ascentM: 0,
      movingSeconds: 0,
      averageSpeedKph: 0,
      currentSpeedKph: 0,
      accuracyM: null,
    };
  }

  const sorted = [...points].sort((a, b) => a.timestamp - b.timestamp);
  let distanceM = 0;
  let ascentM = 0;
  let movingSeconds = 0;

  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1];
    const current = sorted[index];
    const elapsedSeconds = Math.max(0, (current.timestamp - previous.timestamp) / 1000);
    const segment = haversineMeters(previous, current);
    const accuracy = Math.max(previous.accuracy ?? 0, current.accuracy ?? 0);
    const plausible = elapsedSeconds <= 45 && segment <= Math.max(150, elapsedSeconds * 25);
    const accurateEnough = accuracy === 0 || accuracy <= 50;

    if (plausible && accurateEnough && segment >= 1.5) {
      distanceM += segment;
      const speedMps = segment / Math.max(elapsedSeconds, 1);
      if (speedMps > 1) movingSeconds += elapsedSeconds;
    }

    if (
      previous.altitude !== null &&
      current.altitude !== null &&
      accurateEnough &&
      current.altitude - previous.altitude >= 1.5 &&
      current.altitude - previous.altitude <= 20
    ) {
      ascentM += current.altitude - previous.altitude;
    }
  }

  const last = sorted[sorted.length - 1];
  const averageSpeedKph = movingSeconds > 0 ? (distanceM / movingSeconds) * 3.6 : 0;
  const currentSpeedKph = last.speedMps && last.speedMps > 0 ? last.speedMps * 3.6 : 0;
  return {
    distanceM,
    ascentM,
    movingSeconds,
    averageSpeedKph,
    currentSpeedKph,
    accuracyM: last.accuracy,
  };
}
