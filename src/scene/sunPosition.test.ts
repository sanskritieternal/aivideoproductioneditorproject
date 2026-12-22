import test from 'node:test';
import assert from 'node:assert/strict';
import { placeTimeToUtc, sunAt, sunEquatorial, sunForPlace, sunTimes, zoneOffsetMinutes, type SunPlace } from './sunPosition.ts';
import { classicSunAngles, findSunLight, sunFromLight, sunMatchesPlace, withSun } from './sharedSun.ts';

const near = (a: number, b: number, eps: number, what = '') => assert.ok(Math.abs(a - b) <= eps, `${what} ${a} is not ${b} ± ${eps}`);

test('declination and right ascension match Meeus example 25.a (13 October 1992, 0h)', () => {
  const sun = sunEquatorial(2448908.5);
  near(sun.rightAscensionDeg, 198.38083, 0.01, 'right ascension');
  near(sun.declinationDeg, -7.78507, 0.01, 'declination');
});

test('height and bearing match the worked example of the NREL solar position paper', () => {
  // Golden, Colorado, 17 October 2003, 12:30:30, UTC-7: zenith 50.11162, azimuth 194.34024.
  const sun = sunAt(39.742476, -105.1786, Date.UTC(2003, 9, 17, 19, 30, 30));
  near(sun.elevationDeg, 90 - 50.11162, 0.03, 'elevation');
  near(sun.azimuthDeg, 194.34024, 0.03, 'azimuth');
});

test('solstice and equinox heights are what geometry says', () => {
  // Noon height is 90 - latitude + declination: 90 - 51.4779 + 23.44 at Greenwich in June.
  let best = 0;
  for (let m = 660; m < 780; m += 1) best = Math.max(best, sunAt(51.4779, 0, Date.UTC(2024, 5, 20, 0, m), { refraction: false }).elevationDeg);
  near(best, 90 - 51.4779 + 23.44, 0.02);
  // On the equator at the March equinox the sun passes overhead and rises due east.
  const rise = sunAt(0, 0, Date.UTC(2024, 2, 20, 6, 7), { refraction: false });
  near(rise.azimuthDeg, 90, 0.5);
  near(rise.elevationDeg, 0, 1);
});

test('local time uses the zone, summer time included', () => {
  assert.equal(zoneOffsetMinutes('Asia/Kolkata', Date.UTC(2026, 0, 1)), 330);
  assert.equal(zoneOffsetMinutes('Europe/London', Date.UTC(2026, 6, 1)), 60);
  assert.equal(zoneOffsetMinutes('Not/AZone', 0), null);
  assert.equal(placeTimeToUtc({ date: '2026-07-01', time: '12:00', timeZone: 'Europe/London' }), Date.UTC(2026, 6, 1, 11));
  assert.equal(placeTimeToUtc({ date: '2026-01-01', time: '12:00', utcOffsetMin: 330 }), Date.UTC(2026, 0, 1, 6, 30));
  assert.ok(Number.isNaN(placeTimeToUtc({ date: 'soon', time: '12:00' })));
});

const mumbai: SunPlace = { place: 'Mumbai', latitude: 19.076, longitude: 72.8777, timeZone: 'Asia/Kolkata', date: '2026-03-20', time: '16:30' };

test('sunrise and sunset sit around the local noon; the polar night has none', () => {
  const t = sunTimes(mumbai);
  // Near the equinox: day a little over 12 hours, solar noon near 12:46 in Mumbai.
  assert.match(t.sunrise as string, /^06:4\d$/);
  assert.match(t.sunset as string, /^18:[45]\d$/);
  assert.deepEqual(sunTimes({ latitude: 80, longitude: 0, utcOffsetMin: 0, date: '2026-12-21', time: '12:00' }), { sunrise: null, sunset: null });
});

test('the sun light holds the direction, and reading it back gives the same angles', () => {
  const angles = sunForPlace(mumbai)!;
  for (const northDeg of [0, 35, -120]) {
    const lights = withSun([{ id: 'ambient', type: 'ambient', color: '#ffffff', intensity: 0.6 }], angles, northDeg);
    assert.equal(lights.length, 2);
    const back = sunFromLight(findSunLight(lights), northDeg)!;
    near(back.azimuthDeg, angles.azimuthDeg, 0.01);
    near(back.elevationDeg, angles.elevationDeg, 0.01);
    assert.equal(back.hidden, false);
    assert.equal(sunMatchesPlace(findSunLight(lights), { ...mumbai, northDeg }), true);
  }
});

test('an existing sun keeps its colour and power; at night it is switched off and comes back by day', () => {
  const start = [{ id: 'light-key', type: 'directional' as const, color: '#ffeecc', intensity: 1.2, power: 5, position: { x: 5, y: 8, z: 5 } }];
  const night = withSun(start, { azimuthDeg: 10, elevationDeg: -20 });
  assert.equal(night[0].hidden, true);
  const day = withSun(night, { azimuthDeg: 90, elevationDeg: 30 });
  assert.equal(day[0].id, 'light-key');
  assert.equal(day[0].power, 5);
  assert.equal(day[0].color, '#ffeecc');
  assert.equal('hidden' in day[0], false);
  assert.ok(day[0].position!.x > 0, 'morning sun in the east is on the right of the plan');
});

test('the Classic tab gets the same direction in its own counting', async () => {
  const { buildSunPosition } = await import('../utils/setDesignRender.ts');
  const lights = withSun([], { azimuthDeg: 240, elevationDeg: 25 });
  const light = findSunLight(lights)!;
  const classic = classicSunAngles(light)!;
  const p = buildSunPosition(classic.azimuth, classic.elevation, 12);
  near(p.x, light.position!.x, 0.05);
  near(p.y, light.position!.y, 0.05);
  near(p.z, light.position!.z, 0.05);
});
