import { GpxSummary } from '../types';

interface GpxPoint {
  lat: number;
  lon: number;
  ele: number | null;
}

const EARTH_RADIUS_M = 6_371_000;

function radians(value: number): number {
  return (value * Math.PI) / 180;
}

function distance(a: GpxPoint, b: GpxPoint): number {
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const lat1 = radians(a.lat);
  const lat2 = radians(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function parseGpx(xml: string, fallbackName = 'Trasa GPX'): GpxSummary {
  const pointRegex = /<trkpt\b[^>]*\blat=["']([^"']+)["'][^>]*\blon=["']([^"']+)["'][^>]*>([\s\S]*?)<\/trkpt>/gi;
  const points: GpxPoint[] = [];
  let match: RegExpExecArray | null;
  while ((match = pointRegex.exec(xml))) {
    const elevationMatch = /<ele>([^<]+)<\/ele>/i.exec(match[3]);
    points.push({
      lat: Number(match[1]),
      lon: Number(match[2]),
      ele: elevationMatch ? Number(elevationMatch[1]) : null,
    });
  }

  if (points.length < 2 || points.some((point) => !Number.isFinite(point.lat) || !Number.isFinite(point.lon))) {
    throw new Error('Plik nie zawiera poprawnej trasy GPX.');
  }

  let distanceM = 0;
  let elevationGainM = 0;
  for (let index = 1; index < points.length; index += 1) {
    distanceM += distance(points[index - 1], points[index]);
    const previousElevation = points[index - 1].ele;
    const currentElevation = points[index].ele;
    if (previousElevation !== null && currentElevation !== null) {
      const gain = currentElevation - previousElevation;
      if (gain >= 1 && gain <= 30) elevationGainM += gain;
    }
  }

  const nameMatch = /<name>([^<]+)<\/name>/i.exec(xml);
  return {
    name: nameMatch?.[1]?.trim() || fallbackName,
    distanceKm: Math.round((distanceM / 1000) * 10) / 10,
    elevationGainM: Math.round(elevationGainM),
    points: points.length,
  };
}
