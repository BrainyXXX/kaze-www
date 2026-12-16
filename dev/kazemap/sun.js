// Kaze M2 — położenie słońca (NOAA, dokładność ~0,1°). Do cieniowania gór na mapie (światło z tej strony, z której
// naprawdę świeci), do pory dnia stylu (świt / dzień / zmierzch / noc) i później do symulatora słońca i cienia (M8).
const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;

/** { azimuth: 0–360 (od północy, zgodnie z zegarem), altitude: stopnie nad horyzontem } */
export function sunPosition(lat, lng, date = new Date()) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(rad(M)) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * T) + Math.sin(rad(3 * M)) * 0.000289;
  const trueLong = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(rad(omega));
  const decl = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda))));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const eqTime = 4 * deg(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M)) + 4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0))
    - 0.5 * y * y * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
  const minutes = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  const tst = (minutes + eqTime + 4 * lng + 1440) % 1440;
  const ha = tst / 4 < 0 ? tst / 4 + 180 : tst / 4 - 180;
  const zen = deg(Math.acos(Math.sin(rad(lat)) * Math.sin(rad(decl)) + Math.cos(rad(lat)) * Math.cos(rad(decl)) * Math.cos(rad(ha))));
  const altitude = 90 - zen;
  let az = deg(Math.acos(((Math.sin(rad(lat)) * Math.cos(rad(zen))) - Math.sin(rad(decl))) / (Math.cos(rad(lat)) * Math.sin(rad(zen)))));
  az = ha > 0 ? (az + 180) % 360 : (540 - az) % 360;
  return { azimuth: Number.isFinite(az) ? az : 180, altitude };
}

/** Pora dnia dla stylu mapy: dawn | day | dusk | night (zmierzch = ostatnie ~1,5 h słońca, alpenglow). */
export function lightPresetAt(lat, lng, date = new Date()) {
  const { altitude, azimuth } = sunPosition(lat, lng, date);
  if (altitude < -4) return 'night';
  if (altitude < 8) return azimuth < 180 ? 'dawn' : 'dusk';
  return 'day';
}
