/**
 * Where the sun stands for a place, a date and a time.
 *
 * Own implementation of the published low-precision solar formulas (Meeus, "Astronomical Algorithms",
 * chapters 7, 12, 22 and 25, the same formulas NOAA's solar calculator describes). Good to a few hundredths
 * of a degree between 1950 and 2050. No map service, no network, no files.
 *
 * Azimuth is a compass bearing: 0 = north, 90 = east, 180 = south, 270 = west. Elevation is the height
 * above the horizon in degrees.
 */
const RAD = Math.PI / 180;
const wrap360 = (deg: number) => ((deg % 360) + 360) % 360;

export type SunAngles = { azimuthDeg: number; elevationDeg: number };

/** Julian day of a moment (UTC milliseconds). */
export const julianDay = (utcMs: number): number => utcMs / 86_400_000 + 2440587.5;

/** Apparent right ascension and declination of the sun, in degrees. */
export const sunEquatorial = (jd: number): { rightAscensionDeg: number; declinationDeg: number; obliquityDeg: number } => {
  const t = (jd - 2451545) / 36525;
  const meanLongitude = 280.46646 + t * (36000.76983 + t * 0.0003032);
  const meanAnomaly = (357.52911 + t * (35999.05029 - t * 0.0001537)) * RAD;
  const centre = Math.sin(meanAnomaly) * (1.914602 - t * (0.004817 + t * 0.000014))
    + Math.sin(2 * meanAnomaly) * (0.019993 - t * 0.000101)
    + Math.sin(3 * meanAnomaly) * 0.000289;
  const node = (125.04 - 1934.136 * t) * RAD;
  const longitude = (meanLongitude + centre - 0.00569 - 0.00478 * Math.sin(node)) * RAD;
  const obliquityDeg = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(node);
  const eps = obliquityDeg * RAD;
  return {
    rightAscensionDeg: wrap360(Math.atan2(Math.cos(eps) * Math.sin(longitude), Math.cos(longitude)) / RAD),
    declinationDeg: Math.asin(Math.sin(eps) * Math.sin(longitude)) / RAD,
    obliquityDeg,
  };
};

/** Greenwich mean sidereal time in degrees. */
export const siderealDeg = (jd: number): number => {
  const t = (jd - 2451545) / 36525;
  return wrap360(280.46061837 + 360.98564736629 * (jd - 2451545) + t * t * (0.000387933 - t / 38710000));
};

/** Bending of light by the air, in degrees, for a true height above the horizon. */
export const refractionDeg = (elevationDeg: number): number => {
  if (elevationDeg < -1 || elevationDeg > 89.9) return 0;
  return 1.02 / Math.tan((elevationDeg + 10.3 / (elevationDeg + 5.11)) * RAD) / 60;
};

export const sunAt = (latitude: number, longitude: number, utcMs: number, options: { refraction?: boolean } = {}): SunAngles => {
  const jd = julianDay(utcMs);
  const sun = sunEquatorial(jd);
  const hour = (siderealDeg(jd) + longitude - sun.rightAscensionDeg) * RAD;
  const lat = latitude * RAD;
  const dec = sun.declinationDeg * RAD;
  const sinEl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hour);
  const trueElevation = Math.asin(Math.max(-1, Math.min(1, sinEl))) / RAD;
  // Bearing counted from the south, then turned to a compass bearing from the north.
  const fromSouth = Math.atan2(Math.sin(hour), Math.cos(hour) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)) / RAD;
  return {
    azimuthDeg: wrap360(fromSouth + 180),
    elevationDeg: trueElevation + (options.refraction === false ? 0 : refractionDeg(trueElevation)),
  };
};

// ── local time ──────────────────────────────────────────────────────────────

/** Minutes a time zone is ahead of UTC at a moment (summer time included). Null for an unknown zone. */
export const zoneOffsetMinutes = (timeZone: string, utcMs: number): number | null => {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    }).formatToParts(new Date(utcMs));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    const minutes = Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000);
    return Number.isFinite(minutes) ? minutes : null;
  } catch {
    return null;
  }
};

export type SunPlace = {
  /** Name shown to the user. */
  place?: string;
  latitude: number;
  longitude: number;
  /** Zone name such as "Asia/Kolkata"; used first, so summer time is right. */
  timeZone?: string;
  /** Minutes ahead of UTC, used when there is no zone name. */
  utcOffsetMin?: number;
  /** Local date, YYYY-MM-DD. */
  date: string;
  /** Local time, HH:MM. */
  time: string;
  /** Which way north is on the plan: degrees clockwise from "up the page". */
  northDeg?: number;
};

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Local wall time of a place → UTC milliseconds. NaN for a bad date or time. */
export const placeTimeToUtc = (place: Pick<SunPlace, 'date' | 'time' | 'timeZone' | 'utcOffsetMin'>): number => {
  if (!DATE_RE.test(place.date) || !TIME_RE.test(place.time)) return NaN;
  const wall = Date.parse(`${place.date}T${place.time}:00Z`);
  if (!Number.isFinite(wall)) return NaN;
  if (place.timeZone) {
    const first = zoneOffsetMinutes(place.timeZone, wall);
    if (first !== null) {
      // Ask again at the guessed moment: near a clock change the first answer can be an hour off.
      const second = zoneOffsetMinutes(place.timeZone, wall - first * 60000) ?? first;
      return wall - second * 60000;
    }
  }
  return wall - (place.utcOffsetMin ?? 0) * 60000;
};

export const sunForPlace = (place: SunPlace): SunAngles | null => {
  const utc = placeTimeToUtc(place);
  return Number.isFinite(utc) ? sunAt(place.latitude, place.longitude, utc) : null;
};

/** Local sunrise and sunset ("HH:MM") for the place's date; null when the sun does not cross the horizon. */
export const sunTimes = (place: SunPlace): { sunrise: string | null; sunset: string | null } => {
  const start = placeTimeToUtc({ ...place, time: '00:00' });
  if (!Number.isFinite(start)) return { sunrise: null, sunset: null };
  // The upper edge of the sun on the horizon, bent by the air: centre at -0.833 degrees.
  const height = (ms: number) => sunAt(place.latitude, place.longitude, ms, { refraction: false }).elevationDeg + 0.833;
  const cross = (rising: boolean): string | null => {
    const step = 10 * 60000;
    for (let i = 0; i < 144; i += 1) {
      let a = start + i * step;
      let b = a + step;
      const ha = height(a);
      const hb = height(b);
      if (rising ? !(ha < 0 && hb >= 0) : !(ha >= 0 && hb < 0)) continue;
      for (let k = 0; k < 12; k += 1) {
        const mid = (a + b) / 2;
        if ((height(mid) >= 0) === rising) b = mid; else a = mid;
      }
      const minutes = Math.min(1439, Math.round((b - start) / 60000));
      return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    }
    return null;
  };
  return { sunrise: cross(true), sunset: cross(false) };
};

/** A few places to start from. Anything else is typed as latitude and longitude. */
export const SUN_PLACES: Array<{ name: string; latitude: number; longitude: number; timeZone: string }> = [
  { name: 'Mumbai', latitude: 19.076, longitude: 72.8777, timeZone: 'Asia/Kolkata' },
  { name: 'Delhi', latitude: 28.6139, longitude: 77.209, timeZone: 'Asia/Kolkata' },
  { name: 'Kolkata', latitude: 22.5726, longitude: 88.3639, timeZone: 'Asia/Kolkata' },
  { name: 'Chennai', latitude: 13.0827, longitude: 80.2707, timeZone: 'Asia/Kolkata' },
  { name: 'Dubai', latitude: 25.2048, longitude: 55.2708, timeZone: 'Asia/Dubai' },
  { name: 'Singapore', latitude: 1.3521, longitude: 103.8198, timeZone: 'Asia/Singapore' },
  { name: 'Tokyo', latitude: 35.6762, longitude: 139.6503, timeZone: 'Asia/Tokyo' },
  { name: 'Sydney', latitude: -33.8688, longitude: 151.2093, timeZone: 'Australia/Sydney' },
  { name: 'London', latitude: 51.5074, longitude: -0.1278, timeZone: 'Europe/London' },
  { name: 'Berlin', latitude: 52.52, longitude: 13.405, timeZone: 'Europe/Berlin' },
  { name: 'Cairo', latitude: 30.0444, longitude: 31.2357, timeZone: 'Africa/Cairo' },
  { name: 'Cape Town', latitude: -33.9249, longitude: 18.4241, timeZone: 'Africa/Johannesburg' },
  { name: 'New York', latitude: 40.7128, longitude: -74.006, timeZone: 'America/New_York' },
  { name: 'Los Angeles', latitude: 34.0522, longitude: -118.2437, timeZone: 'America/Los_Angeles' },
  { name: 'Mexico City', latitude: 19.4326, longitude: -99.1332, timeZone: 'America/Mexico_City' },
  { name: 'Sao Paulo', latitude: -23.5505, longitude: -46.6333, timeZone: 'America/Sao_Paulo' },
];
