import { beforeEach, describe, it, expect } from 'vitest';
import { readRecentlyViewed, rememberVehicle, clearRecentlyViewed } from './recentlyViewed';
beforeEach(() => localStorage.clear());
describe('Recently viewed browser history', () => {
  it('deduplicates vehicles, puts the latest first, and stores no seller information', () => {
    const a = '000000000000000000000001',
      b = '000000000000000000000002';
    rememberVehicle(a);
    rememberVehicle(b);
    rememberVehicle(a);
    expect(readRecentlyViewed().map((x) => x.id)).toEqual([a, b]);
    expect(Object.keys(readRecentlyViewed()[0]).sort()).toEqual(['id', 'viewedAt']);
  });
  it('bounds history at 12 entries and recovers from corrupt storage', () => {
    for (let i = 1; i <= 15; i++) rememberVehicle(String(i).padStart(24, '0'));
    expect(readRecentlyViewed()).toHaveLength(12);
    localStorage.setItem('motorhub:recently-viewed', 'broken');
    expect(readRecentlyViewed()).toEqual([]);
    rememberVehicle('invalid');
    expect(readRecentlyViewed()).toEqual([]);
  });
  it('clears saved browsing history', () => {
    rememberVehicle('000000000000000000000001');
    clearRecentlyViewed();
    expect(readRecentlyViewed()).toEqual([]);
  });
});
