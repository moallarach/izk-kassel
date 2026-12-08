import React, { useEffect, useState } from 'react';
import {
  Clock,
  Compass,
  HandHeart,
  Info,
  Lock,
  WifiOff,
} from 'lucide-react';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { CommunityInfoTab } from './components/CommunityInfoTab';
import { DiscoverGuestsTab } from './components/DiscoverGuestsTab';
import { HelperScheduleTab } from './components/HelperScheduleTab';
import { PrayerTimesTab } from './components/PrayerTimesTab';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { fetchBootstrap } from './lib/api';
import type { BootstrapPayload } from './types';

type TabKey = 'prayer' | 'helpers' | 'discover' | 'community';

const BOOTSTRAP_CACHE_KEY = 'izk_kassel_bootstrap_cache_v1';

const FALLBACK_BOOTSTRAP: BootstrapPayload = {
  settings: {
    mosqueName: 'IZK Kassel · Al-Huda-Moschee',
    cityQuery: '34125 Kassel, Germany',
    address: 'Josephstraße 5, 34125 Kassel',
    transitInfo: 'KVG Tram & Bus bis Haltestelle Am Stern oder Wesertor (wenige Gehminuten).',
    parkingInfo: 'Öffentliche Parkmöglichkeiten entlang der Josephstraße und in den umliegenden Seitenstraßen.',
    latitude: 51.3204,
    longitude: 9.5015,
    coordinatorWhatsapp: '495614919264',
    iban: 'DE43 5205 0353 0001 1297 99',
    accountHolder: 'Islamisches Zentrum Kassel e. V.',
    bankName: 'Kasseler Sparkasse',
    paypalUrl: 'https://www.izkassel.de',
    jumuahTime: '13:00',
    logoUrl: '/icon.svg',
    heroInteriorImageUrl: '/src/assets/images/mosque_hero_interior_1796728477512.jpg',
    exteriorImageUrl: '/src/assets/images/mosque_exterior_welcome_1796728476424.jpg',
  },
  banner: {
    active: true,
    category: 'jumuah',
    title: 'Jumu’ah-Freitagsgebet im IZK Kassel (Al-Huda-Moschee)',
    message: 'Die Khutbah beginnt in der Winterzeit um 13:00 Uhr in der Josephstraße 5.',
    updatedAt: '',
  },
  iqamaRules: {
    Fajr: { mode: 'offset', offsetMinutes: 25, fixedTime: '06:30' },
    Dhuhr: { mode: 'offset', offsetMinutes: 15, fixedTime: '13:00' },
    Asr: { mode: 'offset', offsetMinutes: 15, fixedTime: '15:15' },
    Maghrib: { mode: 'offset', offsetMinutes: 7, fixedTime: '17:00' },
    Isha: { mode: 'offset', offsetMinutes: 15, fixedTime: '19:00' },
  },
  tasks: [],
  availability: [],
  events: [],
  lostFound: [],
};

const NAV_ITEMS: Array<{
  key: TabKey;
  label: string;
  desktopLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'prayer', label: 'Gebetszeiten', desktopLabel: 'Gebetszeiten', icon: Clock },
  { key: 'helpers', label: 'Mitmachen', desktopLabel: 'Mitmachen', icon: HandHeart },
  { key: 'discover', label: 'Entdecken', desktopLabel: 'Entdecken', icon: Compass },
  { key: 'community', label: 'Gemeinde', desktopLabel: 'Gemeinde', icon: Info },
];

function normalizeBootstrapPayload(raw?: Partial<BootstrapPayload> | null): BootstrapPayload {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const rawIqama = (safe.iqamaRules || {}) as Partial<BootstrapPayload['iqamaRules']>;

  return {
    settings: {
      ...FALLBACK_BOOTSTRAP.settings,
      ...(safe.settings && typeof safe.settings === 'object' ? safe.settings : {}),
    },
    banner: {
      ...FALLBACK_BOOTSTRAP.banner,
      ...(safe.banner && typeof safe.banner === 'object' ? safe.banner : {}),
    },
    iqamaRules: {
      Fajr: { ...FALLBACK_BOOTSTRAP.iqamaRules.Fajr, ...(rawIqama.Fajr || {}) },
      Dhuhr: { ...FALLBACK_BOOTSTRAP.iqamaRules.Dhuhr, ...(rawIqama.Dhuhr || {}) },
      Asr: { ...FALLBACK_BOOTSTRAP.iqamaRules.Asr, ...(rawIqama.Asr || {}) },
      Maghrib: { ...FALLBACK_BOOTSTRAP.iqamaRules.Maghrib, ...(rawIqama.Maghrib || {}) },
      Isha: { ...FALLBACK_BOOTSTRAP.iqamaRules.Isha, ...(rawIqama.Isha || {}) },
    },
    tasks: Array.isArray(safe.tasks) ? safe.tasks : FALLBACK_BOOTSTRAP.tasks,
    availability: Array.isArray(safe.availability) ? safe.availability : FALLBACK_BOOTSTRAP.availability,
    events: Array.isArray(safe.events) ? safe.events : FALLBACK_BOOTSTRAP.events,
    lostFound: Array.isArray(safe.lostFound) ? safe.lostFound : FALLBACK_BOOTSTRAP.lostFound,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('prayer');
  const [data, setData] = useState<BootstrapPayload>(() => {
    try {
      const cached = localStorage.getItem(BOOTSTRAP_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as Partial<BootstrapPayload> | null;
        if (parsed && typeof parsed === 'object' && parsed.settings && typeof parsed.settings === 'object') {
          return normalizeBootstrapPayload(parsed);
        }
        localStorage.removeItem(BOOTSTRAP_CACHE_KEY);
      }
    } catch {
      try {
        localStorage.removeItem(BOOTSTRAP_CACHE_KEY);
      } catch {
        // ignore
      }
    }
    return FALLBACK_BOOTSTRAP;
  });
  const [adminOpen, setAdminOpen] = useState(false);
  const isOnline = useOnlineStatus();

  const updateData = (next: BootstrapPayload) => {
    if (!next || typeof next !== 'object' || !next.settings || typeof next.settings !== 'object') {
      return;
    }
    const normalized = normalizeBootstrapPayload(next);
    setData(normalized);
    try {
      localStorage.setItem(BOOTSTRAP_CACHE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    let active = true;
    fetchBootstrap()
      .then((payload) => {
        if (active && payload && payload.settings) {
          updateData(payload);
        }
      })
      .catch(() => {
        // Offline cache already loaded
      });
    return () => {
      active = false;
    };
  }, []);

  const handleTabChange = (tab: TabKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1E2421] flex flex-col">
      {/* Compact Sticky Top Bar (3-zone contract, <=56px height) */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#E4DDD0] bg-[#FAF7F2]/92 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Zone 1: Mosque Logo + Wordmark */}
          <button
            type="button"
            onClick={() => handleTabChange('prayer')}
            className="flex items-center gap-2.5 min-w-0 font-display text-base sm:text-lg font-semibold tracking-tight text-[#0F5C46] text-left"
          >
            <img
              src={data.settings.logoUrl || '/icon.svg'}
              alt={`${data.settings.mosqueName} Logo`}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallbackApplied) {
                  img.dataset.fallbackApplied = '1';
                  img.src = '/icon.svg';
                }
              }}
              className="h-8 w-8 rounded-lg object-cover border border-[#E4DDD0] bg-white shrink-0"
            />
            <span className="truncate">{data.settings.mosqueName}</span>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav aria-label="Hauptnavigation" className="hidden md:flex items-center gap-7">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleTabChange(item.key)}
                  className={`min-h-[44px] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-[#0F5C46] text-[#0F5C46]'
                      : 'border-transparent text-[#4F5B55] hover:text-[#1E2421]'
                  }`}
                >
                  {item.desktopLabel}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install Prompt + Admin Action */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-white px-3 py-1.5 text-sm font-medium text-[#1E2421] hover:bg-[#EFE9DF] whitespace-nowrap shrink-0"
              aria-label="Vorstand-Dashboard öffnen"
            >
              <Lock className="h-3.5 w-3.5 text-[#0F5C46]" aria-hidden="true" />
              <span>Vorstand</span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-intrusive Offline Notice */}
      {!isOnline && (
        <div className="bg-[#FBF6EB] border-b border-[#C99A3E]/30 px-4 py-2 text-center text-xs font-medium text-[#8C651B] flex items-center justify-center gap-2">
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Offline-Modus aktiv — zwischengespeicherte Zeiten &amp; Infos werden angezeigt.</span>
        </div>
      )}

      {/* Main Content Area (padded above fixed mobile bottom nav) */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-5 pb-24 md:pb-12">
        {activeTab === 'prayer' && (
          <PrayerTimesTab
            settings={data.settings}
            banner={data.banner}
            iqamaRules={data.iqamaRules}
          />
        )}

        {activeTab === 'helpers' && (
          <HelperScheduleTab
            tasks={data.tasks}
            availability={data.availability}
            coordinatorWhatsapp={data.settings.coordinatorWhatsapp}
            onDataUpdate={updateData}
          />
        )}

        {activeTab === 'discover' && (
          <DiscoverGuestsTab
            events={data.events}
            mosqueName={data.settings.mosqueName}
            heroImageUrl={data.settings.heroInteriorImageUrl}
            onDataUpdate={updateData}
          />
        )}

        {activeTab === 'community' && (
          <CommunityInfoTab
            lostFound={data.lostFound}
            settings={data.settings}
          />
        )}
      </main>

      {/* Desktop Footer */}
      <footer className="hidden md:block border-t border-[#E4DDD0] bg-[#FAF7F2] py-6">
        <div className="mx-auto max-w-6xl px-6 flex items-center justify-between text-sm text-[#4F5B55]">
          <span>{data.settings.mosqueName} · {data.settings.address}</span>
          <span>100 % kostenlos &amp; werbefrei für unsere Gemeinde</span>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Tab Bar (4 tabs, h-16, thumb-zone ergonomics) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 md:hidden border-t border-[#E4DDD0] bg-[#FAF7F2]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleTabChange(item.key)}
                aria-current={active ? 'page' : undefined}
                className={`flex h-full flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  active ? 'text-[#0F5C46]' : 'text-[#4F5B55]'
                }`}
              >
                <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
                <span className={`text-[11px] tracking-tight whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Admin Dashboard Modal */}
      <AdminDashboardModal
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        onPublicDataUpdate={updateData}
      />
    </div>
  );
}
