import { describe, expect, it } from 'vitest';
import { calculateRideMetrics, haversineMeters } from '../domain/rideMetrics';
import { LocationPoint } from '../types';

function point(timestamp: number, latitude: number, longitude: number, altitude: number): LocationPoint {
  return {
    sessionId: 's1',
    timestamp,
    latitude,
    longitude,
    altitude,
    accuracy: 5,
    speedMps: 8,
  };
}

describe('ride metrics', () => {
  it('liczy dystans między punktami GPS', () => {
    const a = point(0, 52.2297, 21.0122, 100);
    const b = point(10_000, 52.2306, 21.0122, 103);
    expect(haversineMeters(a, b)).toBeGreaterThan(95);
    expect(haversineMeters(a, b)).toBeLessThan(105);
  });

  it('sumuje wiarygodny dystans i przewyższenie', () => {
    const points = [
      point(0, 52.2297, 21.0122, 100),
      point(10_000, 52.2306, 21.0122, 103),
      point(20_000, 52.2315, 21.0122, 107),
    ];
    const metrics = calculateRideMetrics(points);
    expect(metrics.distanceM).toBeGreaterThan(190);
    expect(metrics.ascentM).toBe(7);
    expect(metrics.averageSpeedKph).toBeGreaterThan(30);
  });

  it('odrzuca skok GPS niemożliwy do przejechania', () => {
    const metrics = calculateRideMetrics([
      point(0, 52.2297, 21.0122, 100),
      point(1_000, 53.2297, 21.0122, 100),
    ]);
    expect(metrics.distanceM).toBe(0);
  });
});
