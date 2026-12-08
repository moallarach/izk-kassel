export type PrayerKey = 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

export interface IqamaRule {
  mode: 'offset' | 'fixed';
  offsetMinutes: number;
  fixedTime: string;
}

export type IqamaRulesMap = Record<Exclude<PrayerKey, 'Sunrise'>, IqamaRule>;

export interface AnnouncementBanner {
  active: boolean;
  category: 'info' | 'jumuah' | 'eilmeldung' | 'janazah';
  title: string;
  message: string;
  updatedAt: string;
}

export interface MosqueSettings {
  mosqueName: string;
  cityQuery: string;
  address: string;
  transitInfo: string;
  parkingInfo: string;
  latitude: number;
  longitude: number;
  coordinatorWhatsapp: string;
  iban: string;
  accountHolder: string;
  bankName: string;
  paypalUrl: string;
  jumuahTime: string;
  logoUrl: string;
  heroInteriorImageUrl: string;
  exteriorImageUrl: string;
}

export interface PublicTask {
  id: string;
  title: string;
  category: 'Gebetsraum' | 'Wudu & Sanitär' | 'Eingang & Schuhe' | 'Küche & Hof' | 'Sonstiges';
  dateLabel: string;
  timeWindow: string;
  durationMinutes: number;
  status: 'open' | 'claimed' | 'done';
  helperFirstName?: string;
  completedAt?: string;
}

export interface AdminTask extends PublicTask {
  helperPhone?: string;
  claimedAt?: string;
}

export interface PublicAvailabilitySlot {
  id: string;
  weekday: string;
  timeRange: string;
  durationMinutes: number;
  helperFirstName: string;
  note?: string;
  createdAt: string;
}

export interface AdminAvailabilitySlot extends PublicAvailabilitySlot {
  helperPhone: string;
}

export interface CommunityEvent {
  id: string;
  title: string;
  dateLabel: string;
  timeLabel: string;
  category: string;
  location: string;
  description: string;
  rsvpCount: number;
}

export interface LostFoundItem {
  id: string;
  title: string;
  category: string;
  foundLocation: string;
  foundDate: string;
  imageUrl: string;
  note?: string;
  claimed?: boolean;
}

export interface TourRequest {
  id: string;
  nameOrGroup: string;
  contact: string;
  preferredDate: string;
  groupSize: number;
  message: string;
  createdAt: string;
  status: 'neu' | 'beantwortet';
}

export interface BootstrapPayload {
  settings: MosqueSettings;
  banner: AnnouncementBanner;
  iqamaRules: IqamaRulesMap;
  tasks: PublicTask[];
  availability: PublicAvailabilitySlot[];
  events: CommunityEvent[];
  lostFound: LostFoundItem[];
}

export interface AdminOverviewPayload extends BootstrapPayload {
  tasks: AdminTask[];
  availability: AdminAvailabilitySlot[];
  tourRequests: TourRequest[];
  communityPin: string;
}
