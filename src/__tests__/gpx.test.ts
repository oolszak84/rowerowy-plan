import { describe, expect, it } from 'vitest';
import { parseGpx } from '../services/gpx';

const GPX = `<?xml version="1.0"?>
<gpx version="1.1"><trk><name>Testowa pętla</name><trkseg>
<trkpt lat="52.2297" lon="21.0122"><ele>100</ele></trkpt>
<trkpt lat="52.2306" lon="21.0122"><ele>103</ele></trkpt>
<trkpt lat="52.2315" lon="21.0122"><ele>107</ele></trkpt>
</trkseg></trk></gpx>`;

describe('parseGpx', () => {
  it('odczytuje nazwę, dystans i przewyższenie', () => {
    const result = parseGpx(GPX);
    expect(result.name).toBe('Testowa pętla');
    expect(result.points).toBe(3);
    expect(result.distanceKm).toBe(0.2);
    expect(result.elevationGainM).toBe(7);
  });

  it('odrzuca plik bez trasy', () => {
    expect(() => parseGpx('<gpx></gpx>')).toThrow(/poprawnej trasy/);
  });
});
