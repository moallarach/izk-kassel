import React, { useEffect, useState } from 'react';
import { BellRing, Clock, MapPin, RefreshCw, Sparkles } from 'lucide-react';
import type { AnnouncementBanner, IqamaRulesMap, MosqueSettings, PrayerKey } from '../types';
import {
  computeIqamaTime,
  fetchPrayerTimes,
  getActivePrayerState,
  PRAYER_LABELS_DE,
  PRAYER_SUBTITLES_DE,
  type PrayerScheduleData,
} from '../utils/prayerUtils';
import { QiblaCompass } from './QiblaCompass';

interface PrayerTimesTabProps {
  settings: MosqueSettings;
  banner: AnnouncementBanner;
  iqamaRules: IqamaRulesMap;
}

const PRAYER_ORDER: PrayerKey[] = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

const BANNER_META: Record<
  AnnouncementBanner['category'],
  { label: string; containerClass: string; badgeTextClass: string }
> = {
  jumuah: {
    label: 'Jumu’ah-Hinweis',
    containerClass: 'border-[#C99A3E]/40 bg-[#FBF6EB]',
    badgeTextClass: 'text-[#8C651B]',
  },
  eilmeldung: {
    label: 'Eilmeldung',
    containerClass: 'border-[#B45309]/35 bg-[#FEF6EE]',
    badgeTextClass: 'text-[#9A3412]',
  },
  janazah: {
    label: 'Janazah-Mitteilung',
    containerClass: 'border-[#4F5B55]/35 bg-[#F2EFEA]',
    badgeTextClass: 'text-[#1E2421]',
  },
  info: {
    label: 'Gemeinde-Info',
    containerClass: 'border-[#0F5C46]/25 bg-[#EBF5F0]',
    badgeTextClass: 'text-[#0F5C46]',
  },
};

export const PrayerTimesTab: React.FC<PrayerTimesTabProps> = ({
  settings,
  banner,
  iqamaRules,
}) => {
  const [customCity, setCustomCity] = useState<string>('');
  const [showCityEditor, setShowCityEditor] = useState(false);
  const [cityInput, setCityInput] = useState('');
  const [schedule, setSchedule] = useState<PrayerScheduleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState<Date>(() => new Date());

  const activeCity = customCity || settings.cityQuery;

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPrayerTimes(activeCity, settings.latitude, settings.longitude).then((res) => {
      if (active) {
        setSchedule(res);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [activeCity, settings.latitude, settings.longitude]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleCitySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cityInput.trim();
    if (cleaned.length >= 2) {
      setCustomCity(cleaned.includes('Germany') || cleaned.includes('Deutschland') ? cleaned : `${cleaned}, Germany`);
      setShowCityEditor(false);
    }
  };

  const activeState = schedule ? getActivePrayerState(schedule.timings, now) : null;
  const bannerStyle = BANNER_META[banner.category] || BANNER_META.info;

  return (
    <div className="space-y-6">
      {/* Community Announcement Banner */}
      {banner.active && banner.title && (
        <section
          aria-label="Aktuelle Gemeinde-Information"
          className={`rounded-2xl border p-4 sm:p-5 ${bannerStyle.containerClass}`}
        >
          <div className="flex items-start gap-3">
            <BellRing className={`h-5 w-5 mt-0.5 shrink-0 ${bannerStyle.badgeTextClass}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className={`text-xs font-semibold tracking-wide ${bannerStyle.badgeTextClass}`}>
                {bannerStyle.label}
              </div>
              <h2 className="mt-0.5 text-base sm:text-lg font-semibold text-[#1E2421]">
                {banner.title}
              </h2>
              {banner.message && (
                <p className="mt-1 text-sm sm:text-base leading-relaxed text-[#4F5B55]">
                  {banner.message}
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Hero: Date + Next Prayer Live Countdown */}
      <section className="rounded-3xl bg-[#0F5C46] text-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#D6EDE4]">
              <span>{schedule?.gregorianDateFormatted || 'Wird geladen…'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#F5D68E]">
                {schedule?.hijriDateFormatted || ''}
              </span>
            </div>

            <h1 className="font-display mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              {settings.mosqueName}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-[#E4F2EC]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#F5D68E]" aria-hidden="true" />
                <span>{activeCity.replace(/,\s*Germany$/i, '')}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>Jumu’ah Freitagsgebet: <strong className="font-mono-nums text-white">{settings.jumuahTime} Uhr</strong></span>
              <button
                type="button"
                onClick={() => {
                  setCityInput(customCity.replace(/,\s*Germany$/i, ''));
                  setShowCityEditor((v) => !v);
                }}
                className="underline decoration-[#F5D68E]/60 underline-offset-4 hover:text-white min-h-[44px] px-1 inline-flex items-center"
              >
                {customCity ? 'Auf Moschee-Ort zurücksetzen' : 'Stadt / PLZ ändern'}
              </button>
            </div>

            {showCityEditor && (
              <form onSubmit={handleCitySubmit} className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={cityInput}
                  onChange={(e) => setCityInput(e.target.value)}
                  placeholder="z. B. 50667 Köln oder Berlin"
                  className="min-h-[44px] rounded-xl bg-white px-3.5 py-2 text-base text-[#1E2421] placeholder:text-[#6B7670] focus:outline-2 focus:outline-[#F5D68E]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#C99A3E] px-4 py-2 text-sm font-semibold text-[#1E2421] hover:bg-[#D8AB4E]"
                >
                  Übernehmen
                </button>
                {customCity && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomCity('');
                      setShowCityEditor(false);
                    }}
                    className="min-h-[44px] rounded-xl border border-white/30 px-3 py-2 text-sm font-medium text-white hover:bg-white/10"
                  >
                    Standard
                  </button>
                )}
              </form>
            )}
          </div>

          {/* Live Countdown Box */}
          <div className="rounded-2xl bg-[#0A4232] border border-white/15 px-5 py-4 sm:min-w-[280px]">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#CDE6DC]">
              <span>Nächstes Gebet</span>
              <span className="inline-flex items-center gap-1 text-[#F5D68E]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Live</span>
              </span>
            </div>
            {activeState ? (
              <div className="mt-1.5 flex items-baseline justify-between gap-4">
                <div>
                  <div className="text-xl font-semibold text-white">
                    {PRAYER_LABELS_DE[activeState.nextPrayer]}
                  </div>
                  <div className="text-sm text-[#CDE6DC] font-mono-nums">
                    Adhan {activeState.nextPrayerTime} Uhr
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[#CDE6DC]">noch</div>
                  <div className="font-mono-nums text-2xl sm:text-3xl font-semibold tracking-tight text-[#F5D68E]">
                    {activeState.countdownFormatted}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-2 text-base text-[#CDE6DC]">Zeiten werden geladen…</div>
            )}
          </div>
        </div>
      </section>

      {/* Daily Prayer Times Grid */}
      <section aria-labelledby="prayer-grid-heading">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 id="prayer-grid-heading" className="font-display text-2xl font-semibold text-[#1E2421]">
              Heutige Gebetszeiten &amp; Iqama
            </h2>
            <p className="text-sm text-[#4F5B55]">
              Adhan (Gebetsruf) oben · Iqama (Gebetsbeginn in der Moschee) darunter
              {schedule?.isCachedFallback ? ' · Offline-Zwischenspeicher aktiv' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              fetchPrayerTimes(activeCity, settings.latitude, settings.longitude).then((res) => {
                setSchedule(res);
                setLoading(false);
              });
            }}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#E4DDD0] bg-white px-3.5 py-2 text-sm font-medium text-[#1E2421] hover:bg-[#F3EDE3] whitespace-nowrap shrink-0"
            aria-label="Gebetszeiten aktualisieren"
          >
            <RefreshCw className={`h-4 w-4 text-[#0F5C46] ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Aktualisieren</span>
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          {PRAYER_ORDER.map((key) => {
            const adhan = schedule?.timings[key] || '--:--';
            const iqama = schedule ? computeIqamaTime(key, adhan, iqamaRules) : null;
            const isCurrent = activeState?.currentPrayer === key;
            const isNext = activeState?.nextPrayer === key;

            return (
              <div
                key={key}
                className={`rounded-2xl border p-4 transition-colors flex flex-col justify-between ${
                  isCurrent
                    ? 'border-[#0F5C46] bg-[#E8F3EE]'
                    : isNext
                    ? 'border-[#C99A3E] bg-[#FBF6EB]'
                    : 'border-[#E4DDD0] bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-[#1E2421]">
                      {PRAYER_LABELS_DE[key]}
                    </span>
                    {isCurrent && (
                      <span className="text-xs font-semibold text-[#0F5C46]">
                        Aktuell
                      </span>
                    )}
                    {!isCurrent && isNext && (
                      <span className="text-xs font-semibold text-[#8C651B]">
                        Nächstes
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#4F5B55] mt-0.5">
                    {PRAYER_SUBTITLES_DE[key]}
                  </div>
                </div>

                <div className="mt-4">
                  <div className="font-mono-nums text-2xl sm:text-[26px] font-semibold text-[#1E2421]">
                    {adhan}
                  </div>
                  <div className="mt-2 pt-2 border-t border-[#E4DDD0]/80 text-sm">
                    {iqama ? (
                      <div className="flex items-center justify-between text-[#0F5C46] font-medium">
                        <span>Iqama</span>
                        <span className="font-mono-nums font-semibold">{iqama}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-[#4F5B55] inline-flex items-center gap-1">
                        <Sparkles className="h-3.5 w-3.5 text-[#B88933]" aria-hidden="true" />
                        <span>Kein Iqama</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Integrated Digital Qibla Compass */}
      <QiblaCompass
        defaultLat={schedule?.latitude ?? settings.latitude}
        defaultLon={schedule?.longitude ?? settings.longitude}
        locationLabel={schedule?.locationLabel.replace(/,\s*Germany$/i, '') || '34125 Kassel'}
      />
    </div>
  );
};
