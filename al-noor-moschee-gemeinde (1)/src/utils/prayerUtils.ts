import type { IqamaRule, IqamaRulesMap, PrayerKey } from '../types';

export interface PrayerScheduleData {
  timings: Record<PrayerKey, string>;
  hijriDateFormatted: string;
  gregorianDateFormatted: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
  fetchedAt: string;
  isCachedFallback?: boolean;
}

const CACHE_KEY = 'alnoor_prayer_cache_v1';

const HIJRI_MONTHS_DE: Record<number, string> = {
  1: 'Muharram',
  2: 'Safar',
  3: 'Rabi’ al-awwal',
  4: 'Rabi’ ath-thani',
  5: 'Dschumada l-ula',
  6: 'Dschumada th-thaniya',
  7: 'Radschab',
  8: 'Scha’ban',
  9: 'Ramadan',
  10: 'Schawwal',
  11: 'Dhu l-qa’da',
  12: 'Dhu l-hiddscha',
};

export const PRAYER_LABELS_DE: Record<PrayerKey, string> = {
  Fajr: 'Fajr',
  Sunrise: 'Shuruq',
  Dhuhr: 'Dhuhr',
  Asr: 'Asr',
  Maghrib: 'Maghrib',
  Isha: 'Isha',
};

export const PRAYER_SUBTITLES_DE: Record<PrayerKey, string> = {
  Fajr: 'Morgendämmerung',
  Sunrise: 'Sonnenaufgang',
  Dhuhr: 'Mittagsgebet',
  Asr: 'Nachmittagsgebet',
  Maghrib: 'Abendgebet',
  Isha: 'Nachtgebet',
};

function stripTimezoneSuffix(raw: string): string {
  const match = raw.match(/(\d{1,2}:\d{2})/);
  return match ? match[1].padStart(5, '0') : '00:00';
}

export function formatGregorianDe(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatFallbackHijriDe(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('de-DE-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return 'Islamischer Kalender';
  }
}

export async function fetchPrayerTimes(
  cityQuery: string,
  fallbackLat: number,
  fallbackLon: number
): Promise<PrayerScheduleData> {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const dateStr = `${dd}-${mm}-${yyyy}`;
  const todayKey = `${yyyy}-${mm}-${dd}:${cityQuery.toLowerCase()}`;

  try {
    const url = `https://api.aladhan.com/v1/timingsByAddress/${dateStr}?address=${encodeURIComponent(
      cityQuery
    )}&method=3&school=0`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Aladhan HTTP ${res.status}`);
    const json = await res.json();
    const data = json?.data;
    if (!data?.timings) throw new Error('Aladhan Daten unvollständig');

    const hijri = data.date?.hijri;
    const monthNum = Number(hijri?.month?.number);
    const hijriMonthName = HIJRI_MONTHS_DE[monthNum] || hijri?.month?.en || '';
    const hijriDateFormatted = hijri?.day
      ? `${hijri.day}. ${hijriMonthName} ${hijri.year} n. H.`
      : formatFallbackHijriDe(now);

    const metaLat = Number(data.meta?.latitude);
    const metaLon = Number(data.meta?.longitude);

    const result: PrayerScheduleData = {
      timings: {
        Fajr: stripTimezoneSuffix(data.timings.Fajr),
        Sunrise: stripTimezoneSuffix(data.timings.Sunrise),
        Dhuhr: stripTimezoneSuffix(data.timings.Dhuhr),
        Asr: stripTimezoneSuffix(data.timings.Asr),
        Maghrib: stripTimezoneSuffix(data.timings.Maghrib),
        Isha: stripTimezoneSuffix(data.timings.Isha),
      },
      hijriDateFormatted,
      gregorianDateFormatted: formatGregorianDe(now),
      locationLabel: cityQuery,
      latitude: Number.isFinite(metaLat) && metaLat !== 0 ? metaLat : fallbackLat,
      longitude: Number.isFinite(metaLon) && metaLon !== 0 ? metaLon : fallbackLon,
      fetchedAt: new Date().toISOString(),
      isCachedFallback: false,
    };

    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ key: todayKey, data: result }));
    } catch {
      // ignore storage quota errors
    }

    return result;
  } catch {
    try {
      const cachedRaw = localStorage.getItem(CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as { key: string; data: PrayerScheduleData };
        if (parsed?.data?.timings) {
          return {
            ...parsed.data,
            gregorianDateFormatted: formatGregorianDe(now),
            isCachedFallback: true,
          };
        }
      }
    } catch {
      // ignore parse errors
    }

    return {
      timings: {
        Fajr: '06:18',
        Sunrise: '08:16',
        Dhuhr: '12:24',
        Asr: '14:15',
        Maghrib: '16:28',
        Isha: '18:14',
      },
      hijriDateFormatted: formatFallbackHijriDe(now),
      gregorianDateFormatted: formatGregorianDe(now),
      locationLabel: cityQuery,
      latitude: fallbackLat,
      longitude: fallbackLon,
      fetchedAt: new Date().toISOString(),
      isCachedFallback: true,
    };
  }
}

export function timeStringToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTimeString(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeIqamaTime(
  prayer: PrayerKey,
  adhanTime: string,
  rules: IqamaRulesMap
): string | null {
  if (prayer === 'Sunrise') return null;
  const rule: IqamaRule | undefined = rules[prayer];
  if (!rule) return null;
  if (rule.mode === 'fixed' && /^\d{2}:\d{2}$/.test(rule.fixedTime)) {
    return rule.fixedTime;
  }
  const baseMins = timeStringToMinutes(adhanTime);
  return minutesToTimeString(baseMins + (rule.offsetMinutes || 0));
}

export interface ActivePrayerState {
  currentPrayer: PrayerKey;
  nextPrayer: PrayerKey;
  nextPrayerTime: string;
  countdownFormatted: string;
}

export function getActivePrayerState(
  timings: Record<PrayerKey, string>,
  now: Date = new Date()
): ActivePrayerState {
  const order: PrayerKey[] = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  const entries = order.map((key) => ({
    key,
    time: timings[key],
    seconds: timeStringToMinutes(timings[key]) * 60,
  }));

  let nextIdx = entries.findIndex((entry) => entry.seconds > nowSeconds);
  let diffSeconds = 0;

  if (nextIdx === -1) {
    nextIdx = 0; // Tomorrow's Fajr
    diffSeconds = 86400 - nowSeconds + entries[0].seconds;
  } else {
    diffSeconds = entries[nextIdx].seconds - nowSeconds;
  }

  const currentIdx = (nextIdx - 1 + entries.length) % entries.length;
  const hrs = Math.floor(diffSeconds / 3600);
  const mins = Math.floor((diffSeconds % 3600) / 60);
  const secs = diffSeconds % 60;

  return {
    currentPrayer: entries[currentIdx].key,
    nextPrayer: entries[nextIdx].key,
    nextPrayerTime: entries[nextIdx].time,
    countdownFormatted: `${String(hrs).padStart(2, '0')}:${String(mins).padStart(
      2,
      '0'
    )}:${String(secs).padStart(2, '0')}`,
  };
}

export function calculateQiblaBearing(latDeg: number, lonDeg: number): number {
  const kaabaLat = (21.4225 * Math.PI) / 180;
  const kaabaLon = (39.8262 * Math.PI) / 180;
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;

  const dLon = kaabaLon - lon;
  const y = Math.sin(dLon) * Math.cos(kaabaLat);
  const x =
    Math.cos(lat) * Math.sin(kaabaLat) -
    Math.sin(lat) * Math.cos(kaabaLat) * Math.cos(dLon);
  const bearingRad = Math.atan2(y, x);
  const bearingDeg = ((bearingRad * 180) / Math.PI + 360) % 360;
  return Math.round(bearingDeg);
}

export function getCardinalDirectionDe(deg: number): string {
  const dirs = ['Norden', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
  return dirs[Math.round(deg / 45) % 8];
}
