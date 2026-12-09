import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, deviceViews, readSettings, scaleFor } from './devices';

describe('device preview settings', () => {
  it('falls back to the defaults for anything missing or unknown', () => {
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(readSettings('not json')).toEqual(DEFAULT_SETTINGS);
    expect(
      readSettings(
        JSON.stringify({ shown: ['watch', 'phone'], customWidth: 99999, zoom: '33', sync: false })
      )
    ).toEqual({ ...DEFAULT_SETTINGS, shown: ['phone'], customWidth: 2560, sync: false });
    // Nothing shown is not a choice: all four come back.
    expect(readSettings(JSON.stringify({ shown: [] })).shown).toEqual(DEFAULT_SETTINGS.shown);
  });
});

describe('device views', () => {
  it('draws the shown devices narrowest first, rotated ones on their side', () => {
    const views = deviceViews({
      ...DEFAULT_SETTINGS,
      shown: ['custom', 'desktop', 'phone'],
      rotated: ['phone', 'desktop'],
      customWidth: 1100
    });
    expect(views.map((v) => [v.id, v.width, v.height])).toEqual([
      ['phone', 844, 390],
      // Not rotatable: the setting is ignored.
      ['desktop', 1440, 900],
      ['custom', 1100, 900]
    ]);
  });

  it('can show one device alone', () => {
    expect(deviceViews(DEFAULT_SETTINGS, 'tablet').map((v) => v.id)).toEqual(['tablet']);
  });
});

describe('scale', () => {
  const views = [
    { width: 390, height: 844 },
    { width: 1440, height: 900 }
  ];
  const opts = { gap: 20, chrome: 40 };

  it('fits every device in one row, by width or by height, never above 100%', () => {
    expect(scaleFor('fit', views, { width: 935, height: 2000 }, opts)).toBeCloseTo(0.5);
    expect(scaleFor('fit', views, { width: 99999, height: 490 }, opts)).toBeCloseTo(0.5);
    expect(scaleFor('fit', views, { width: 99999, height: 99999 }, opts)).toBe(1);
  });

  it('uses the zoom as given otherwise', () => {
    expect(scaleFor('75', views, { width: 100, height: 100 }, opts)).toBe(0.75);
    expect(scaleFor('fit', [], { width: 100, height: 100 }, opts)).toBe(1);
  });
});
