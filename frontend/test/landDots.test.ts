import { describe, expect, it } from 'vitest';
import { LAND_DOTS } from '../src/components/globe/landDots';

const RADIANS = Math.PI / 180;

/** Great-circle distance in degrees between two points. */
function angularDistance(latA: number, lngA: number, latB: number, lngB: number): number {
  const cosine =
    Math.sin(latA * RADIANS) * Math.sin(latB * RADIANS) +
    Math.cos(latA * RADIANS) * Math.cos(latB * RADIANS) * Math.cos((lngA - lngB) * RADIANS);
  return Math.acos(Math.min(1, Math.max(-1, cosine))) / RADIANS;
}

function nearestDotDistance(lat: number, lng: number): number {
  let nearest = Infinity;
  for (let i = 0; i < LAND_DOTS.length; i += 2) {
    nearest = Math.min(nearest, angularDistance(lat, lng, LAND_DOTS[i]! / 10, LAND_DOTS[i + 1]! / 10));
  }
  return nearest;
}

describe('LAND_DOTS', () => {
  it('stores whole latitude/longitude pairs inside valid ranges', () => {
    expect(LAND_DOTS.length % 2).toBe(0);
    for (let i = 0; i < LAND_DOTS.length; i += 2) {
      expect(Math.abs(LAND_DOTS[i]! / 10)).toBeLessThanOrEqual(90);
      expect(Math.abs(LAND_DOTS[i + 1]! / 10)).toBeLessThanOrEqual(180);
    }
  });

  it('covers roughly the share of the globe that is land', () => {
    const dots = LAND_DOTS.length / 2;
    expect(dots).toBeGreaterThan(2500);
    expect(dots).toBeLessThan(4500);
  });

  it('places dots on well-known land and leaves remote ocean empty', () => {
    expect(nearestDotDistance(48.85, 2.35)).toBeLessThan(4); // Paris
    expect(nearestDotDistance(37.77, -122.42)).toBeLessThan(4); // San Francisco
    expect(nearestDotDistance(35.7, 139.7)).toBeLessThan(4); // Tokyo
    expect(nearestDotDistance(-30, -130)).toBeGreaterThan(10); // remote South Pacific
    expect(nearestDotDistance(15, -40)).toBeGreaterThan(10); // mid North Atlantic
  });
});
