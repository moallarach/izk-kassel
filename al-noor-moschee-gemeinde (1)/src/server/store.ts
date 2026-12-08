import fs from 'fs';
import path from 'path';
import type {
  AdminAvailabilitySlot,
  AdminOverviewPayload,
  AdminTask,
  AnnouncementBanner,
  BootstrapPayload,
  CommunityEvent,
  IqamaRulesMap,
  LostFoundItem,
  MosqueSettings,
  TourRequest,
} from '../types.ts';

export interface MosqueDatabase {
  adminPasscodeHash: string | null;
  adminTokenVersion?: number;
  communityPin: string;
  settings: MosqueSettings;
  banner: AnnouncementBanner;
  iqamaRules: IqamaRulesMap;
  tasks: AdminTask[];
  availability: AdminAvailabilitySlot[];
  events: CommunityEvent[];
  lostFound: LostFoundItem[];
  tourRequests: TourRequest[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'mosque-db.json');

function createInitialDatabase(): MosqueDatabase {
  const nowIso = new Date().toISOString();
  return {
    adminPasscodeHash: null,
    adminTokenVersion: 1,
    communityPin: '1447',
    settings: {
      mosqueName: 'IZK Kassel · Al-Huda-Moschee',
      cityQuery: '34125 Kassel, Germany',
      address: 'Josephstraße 5, 34125 Kassel',
      transitInfo: 'KVG Tram & Bus bis Haltestelle Am Stern oder Wesertor (wenige Gehminuten in den Stadtteil Wesertor).',
      parkingInfo: 'Öffentliche Parkmöglichkeiten entlang der Josephstraße und in den umliegenden Seitenstraßen im Stadtteil Wesertor.',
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
      message: 'Die Khutbah beginnt in der Winterzeit um 13:00 Uhr in der Josephstraße 5. Bitte rechtzeitig eintreffen und Rücksicht auf die Nachbarschaft nehmen.',
      updatedAt: nowIso,
    },
    iqamaRules: {
      Fajr: { mode: 'offset', offsetMinutes: 25, fixedTime: '06:30' },
      Dhuhr: { mode: 'offset', offsetMinutes: 15, fixedTime: '13:00' },
      Asr: { mode: 'offset', offsetMinutes: 15, fixedTime: '15:15' },
      Maghrib: { mode: 'offset', offsetMinutes: 7, fixedTime: '17:00' },
      Isha: { mode: 'offset', offsetMinutes: 15, fixedTime: '19:00' },
    },
    tasks: [
      {
        id: 'task-1',
        title: 'Gebetsteppich im Hauptsaal saugen',
        category: 'Gebetsraum',
        dateLabel: 'Donnerstag, 10.12.',
        timeWindow: '18:30 – 19:00 Uhr',
        durationMinutes: 25,
        status: 'open',
      },
      {
        id: 'task-2',
        title: 'Wudu-Bereich & Waschräume reinigen',
        category: 'Wudu & Sanitär',
        dateLabel: 'Freitag, 11.12.',
        timeWindow: '10:30 – 11:15 Uhr',
        durationMinutes: 35,
        status: 'claimed',
        helperFirstName: 'Bilal',
        helperPhone: '+49 176 5550192',
        claimedAt: nowIso,
      },
      {
        id: 'task-3',
        title: 'Schuhregale ordnen & Eingang fegen',
        category: 'Eingang & Schuhe',
        dateLabel: 'Freitag, 11.12.',
        timeWindow: '14:30 – 14:50 Uhr',
        durationMinutes: 20,
        status: 'open',
      },
      {
        id: 'task-4',
        title: 'Teeküche aufräumen & Müll rausstellen',
        category: 'Küche & Hof',
        dateLabel: 'Samstag, 12.12.',
        timeWindow: '17:00 – 17:25 Uhr',
        durationMinutes: 25,
        status: 'done',
        helperFirstName: 'Amina',
        helperPhone: '+49 151 5550148',
        completedAt: nowIso,
      },
      {
        id: 'task-5',
        title: 'Frauen-Gebetsbereich lüften & ordnen',
        category: 'Gebetsraum',
        dateLabel: 'Sonntag, 13.12.',
        timeWindow: '11:00 – 11:25 Uhr',
        durationMinutes: 25,
        status: 'open',
      },
    ],
    availability: [
      {
        id: 'avail-1',
        weekday: 'Samstag',
        timeRange: '14:00 – 15:00 Uhr',
        durationMinutes: 45,
        helperFirstName: 'Yusuf',
        helperPhone: '+49 172 5550113',
        note: 'Kann bei Bedarf Einkäufe oder Hofpflege übernehmen',
        createdAt: nowIso,
      },
    ],
    events: [
      {
        id: 'evt-1',
        title: 'Tag der offenen Moschee & Nachbarschaftscafé',
        dateLabel: 'Sonntag, 13.12.',
        timeLabel: '14:00 – 17:00 Uhr',
        category: 'Offen für alle',
        location: 'Gemeindesaal & Gebetsraum',
        description: 'Führung durch die Moschee, offene Fragerunde, Tee und frisches Gebäck für Nachbarn, Familien und Interessierte.',
        rsvpCount: 18,
      },
      {
        id: 'evt-2',
        title: 'Gemeinsames Sonntags-Frühstück nach Fajr',
        dateLabel: 'Sonntag, 20.12.',
        timeLabel: '07:30 – 09:30 Uhr',
        category: 'Gemeinschaft',
        location: 'Teeküche & Speiseraum',
        description: 'Herzliches Beisammensein für Jung und Alt mit warmem Tee, Oliven, Brot und kurzem Impuls-Vortrag.',
        rsvpCount: 24,
      },
      {
        id: 'evt-3',
        title: 'Jugendabend: Leben in Verantwortung',
        dateLabel: 'Freitag, 18.12.',
        timeLabel: '19:30 – 21:00 Uhr',
        category: 'Jugend (14–25 J.)',
        location: 'Jugendraum OG',
        description: 'Austausch auf Augenhöhe auf Deutsch, Pizza-Runde und gemeinsames Isha-Gebet.',
        rsvpCount: 12,
      },
      {
        id: 'evt-4',
        title: 'Koran-Lese- & Tajwid-Kurs für Einsteiger',
        dateLabel: 'Jeden Mittwoch',
        timeLabel: '18:15 – 19:15 Uhr',
        category: 'Bildung',
        location: 'Unterrichtsraum 1',
        description: 'Schritt-für-Schritt Leseförderung in ruhiger Kleingruppe — auch ohne Vorkenntnisse.',
        rsvpCount: 9,
      },
    ],
    lostFound: [
      {
        id: 'lf-1',
        title: 'Silberne Armbanduhr & braunes Schlüsseletui',
        category: 'Wertsachen',
        foundLocation: 'Männer-Wudu-Bereich, Ablage rechts',
        foundDate: '06.12.2026',
        imageUrl: '/src/assets/images/lost_found_watch_1796728476152.jpg',
        note: 'Abzuholen beim Hausmeister nach Dhuhr oder Jumu’ah.',
        claimed: false,
      },
      {
        id: 'lf-2',
        title: 'Salbeigrünes Leinentuch & Lesebrille im Filzetui',
        category: 'Kleidung & Brillen',
        foundLocation: 'Frauen-Gebetsbereich, hintere Reihe',
        foundDate: '04.12.2026',
        imageUrl: '/src/assets/images/lost_found_scarf_1796728476267.jpg',
        note: 'Liegt sicher im Büro-Schrank des Vorstands.',
        claimed: false,
      },
      {
        id: 'lf-3',
        title: 'Grüne Trinkflasche & kleines Notizbuch',
        category: 'Alltag',
        foundLocation: 'Schuhregal Eingangsbereich',
        foundDate: '01.12.2026',
        imageUrl: '/src/assets/images/lost_found_bottle_1796728477206.jpg',
        note: 'Nach dem Jugendabend gefunden.',
        claimed: false,
      },
    ],
    tourRequests: [],
  };
}

let cachedDb: MosqueDatabase | null = null;

export function loadDatabase(): MosqueDatabase {
  if (cachedDb) return cachedDb;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDatabase();
    saveDatabase(initial);
    cachedDb = initial;
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as MosqueDatabase;
    const defaults = createInitialDatabase();
    parsed.settings = {
      ...defaults.settings,
      ...(parsed.settings || {}),
    };
    cachedDb = parsed;
    return parsed;
  } catch {
    const initial = createInitialDatabase();
    saveDatabase(initial);
    cachedDb = initial;
    return initial;
  }
}

export function saveDatabase(db: MosqueDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
  cachedDb = db;
}

export function toPublicPayload(db: MosqueDatabase): BootstrapPayload {
  return {
    settings: db.settings,
    banner: db.banner,
    iqamaRules: db.iqamaRules,
    tasks: db.tasks.map(({ helperPhone: _phone, claimedAt: _claimedAt, ...pub }) => pub),
    availability: db.availability.map(({ helperPhone: _phone, ...pub }) => pub),
    events: db.events,
    lostFound: db.lostFound.filter((item) => !item.claimed),
  };
}

export function toAdminPayload(db: MosqueDatabase): AdminOverviewPayload {
  return {
    settings: db.settings,
    banner: db.banner,
    iqamaRules: db.iqamaRules,
    tasks: db.tasks,
    availability: db.availability,
    events: db.events,
    lostFound: db.lostFound,
    tourRequests: db.tourRequests,
    communityPin: db.communityPin,
  };
}
