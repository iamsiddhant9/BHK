import { describe, expect, it } from 'vitest';
import { buildGoogleMapsUrl, computeListingMapBounds } from './mapUtils';

describe('PropertyMap helpers', () => {
  it('builds encoded Google Maps directions URLs', () => {
    const url = buildGoogleMapsUrl(19.0308, 73.0637, 'Sector 3 Kharghar');
    expect(url).toContain('https://www.google.com/maps/search/?api=1&query=');
    expect(url).toContain('19.0308%2C73.0637');
    expect(url).toContain('Sector%203%20Kharghar');
  });

  it('computes geographic bounding boxes while ignoring invalid coordinates', () => {
    expect(computeListingMapBounds([])).toBeNull();
    expect(
      computeListingMapBounds([
        { latitude: Number.NaN, longitude: 73.0 },
        { latitude: 19.0247, longitude: 73.063 },
        { latitude: 19.0432, longitude: 73.0672 },
      ])
    ).toEqual([
      [19.0247, 73.063],
      [19.0432, 73.0672],
    ]);
  });
});
