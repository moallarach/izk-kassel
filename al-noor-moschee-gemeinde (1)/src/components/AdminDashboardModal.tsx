import React, { useEffect, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  adminAddEvent,
  adminAddLostFound,
  adminAddTask,
  adminDeleteAllAvailability,
  adminDeleteAllTasks,
  adminDeleteAvailability,
  adminDeleteEvent,
  adminDeleteLostFound,
  adminDeleteTask,
  adminDeleteTourRequest,
  adminResetAllTasks,
  adminResetTask,
  adminToggleLostClaimed,
  adminToggleTourStatus,
  adminUpdateEvent,
  adminUpdateLostFound,
  adminUpdateTask,
  adminUploadImage,
  changeAdminPassword,
  claimAdminPassword,
  fetchAdminStatus,
  loginAdmin,
  saveAdminConfig,
} from '../lib/api';
import type {
  AdminOverviewPayload,
  AdminTask,
  AnnouncementBanner,
  BootstrapPayload,
  CommunityEvent,
  IqamaRulesMap,
  LostFoundItem,
  MosqueSettings,
} from '../types';

interface AdminDashboardModalProps {
  open: boolean;
  onClose: () => void;
  onPublicDataUpdate: (payload: BootstrapPayload) => void;
}

const DEFAULT_LOGO_URL = '/icon.svg';
const DEFAULT_HERO_IMAGE_URL = '/src/assets/images/mosque_hero_interior_1796728477512.jpg';
const DEFAULT_EXTERIOR_IMAGE_URL = '/src/assets/images/mosque_exterior_welcome_1796728476424.jpg';

const SAMPLE_LOST_IMAGES = [
  {
    label: 'Uhr & Schlüsseletui',
    url: '/src/assets/images/lost_found_watch_1796728476152.jpg',
  },
  {
    label: 'Tuch & Lesebrille',
    url: '/src/assets/images/lost_found_scarf_1796728476267.jpg',
  },
  {
    label: 'Trinkflasche & Buch',
    url: '/src/assets/images/lost_found_bottle_1796728477206.jpg',
  },
];

async function compressAndUploadImage(
  file: File,
  token: string,
  options?: { maxDim?: number; preferPng?: boolean }
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Bitte nur Bilddateien (PNG, JPG oder WebP) auswählen.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Die ausgewählte Datei ist größer als 15 MB.');
  }

  const maxDim = options?.maxDim ?? 1200;
  const preferPng = Boolean(options?.preferPng && file.type === 'image/png');

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Bilddatei konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Bildformat wird nicht unterstützt. Bitte PNG, JPG oder WebP wählen.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Bildverarbeitung im Browser nicht verfügbar.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const outputMime = preferPng ? 'image/png' : 'image/jpeg';
  const compressedDataUrl = canvas.toDataURL(outputMime, preferPng ? undefined : 0.84);

  return adminUploadImage(token, compressedDataUrl);
}

export const AdminDashboardModal: React.FC<AdminDashboardModalProps> = ({
  open,
  onClose,
  onPublicDataUpdate,
}) => {
  // Keep admin session token strictly in React memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [section, setSection] = useState<'banner' | 'tasks' | 'events' | 'settings'>('banner');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Editable config drafts
  const [bannerDraft, setBannerDraft] = useState<AnnouncementBanner | null>(null);
  const [iqamaDraft, setIqamaDraft] = useState<IqamaRulesMap | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<MosqueSettings | null>(null);
  const [pinDraft, setPinDraft] = useState('');

  // New Task Draft
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCat, setNewTaskCat] = useState<AdminTask['category']>('Gebetsraum');
  const [newTaskDate, setNewTaskDate] = useState('Freitag, 11.12.');
  const [newTaskTime, setNewTaskTime] = useState('15:00 – 15:30 Uhr');
  const [newTaskDuration, setNewTaskDuration] = useState(25);

  // New Event Draft
  const [newEvtTitle, setNewEvtTitle] = useState('');
  const [newEvtDate, setNewEvtDate] = useState('');
  const [newEvtTime, setNewEvtTime] = useState('');
  const [newEvtCat, setNewEvtCat] = useState('Gemeinschaft');
  const [newEvtLoc, setNewEvtLoc] = useState('Gemeindesaal');
  const [newEvtDesc, setNewEvtDesc] = useState('');

  // New Lost & Found Draft
  const [newLfTitle, setNewLfTitle] = useState('');
  const [newLfCat, setNewLfCat] = useState('Alltag');
  const [newLfLoc, setNewLfLoc] = useState('');
  const [newLfNote, setNewLfNote] = useState('');
  const [newLfImage, setNewLfImage] = useState(SAMPLE_LOST_IMAGES[0].url);

  // Inline Edit States
  const [editingTask, setEditingTask] = useState<AdminTask | null>(null);
  const [editingEvent, setEditingEvent] = useState<CommunityEvent | null>(null);
  const [editingLost, setEditingLost] = useState<LostFoundItem | null>(null);

  // Admin Password Change
  const [usesEnvPasscode, setUsesEnvPasscode] = useState(false);
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');

  // Image Upload State
  const [uploadingImageKey, setUploadingImageKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAuthError(null);
    fetchAdminStatus()
      .then((data) => {
        setNeedsBootstrap(Boolean(data.needsBootstrap));
        setUsesEnvPasscode(Boolean(data.usesEnvPasscode));
      })
      .catch((err) => {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Keine Verbindung zur Datenbank möglich.'
        );
      });
  }, [open]);

  const hydrateDrafts = (data: AdminOverviewPayload) => {
    setOverview(data);
    setBannerDraft(data.banner);
    setIqamaDraft(data.iqamaRules);
    setSettingsDraft(data.settings);
    setPinDraft(data.communityPin);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const json = needsBootstrap
        ? await claimAdminPassword(passwordInput)
        : await loginAdmin(passwordInput);
      setToken(json.token);
      setNeedsBootstrap(false);
      setPasswordInput('');
      hydrateDrafts(json.overview);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen.');
    } finally {
      setAuthLoading(false);
    }
  };

  const flashStatus = (msg: string) => {
    setErrorMsg(null);
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3000);
  };

  const saveConfig = async () => {
    if (!token) return;
    setErrorMsg(null);
    try {
      const json = await saveAdminConfig(token, {
        settings: settingsDraft,
        banner: bannerDraft,
        iqamaRules: iqamaDraft,
        communityPin: pinDraft,
      });
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      flashStatus('Einstellungen erfolgreich gespeichert.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.');
    }
  };

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setErrorMsg(null);
    try {
      const json = await adminAddTask(token, {
        title: newTaskTitle,
        category: newTaskCat,
        dateLabel: newTaskDate,
        timeWindow: newTaskTime,
        durationMinutes: newTaskDuration,
      });
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      setNewTaskTitle('');
      flashStatus('Helfer-Aufgabe angelegt.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Aufgabe konnte nicht erstellt werden.');
    }
  };

  const saveEditedTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingTask) return;
    setErrorMsg(null);
    try {
      const json = await adminUpdateTask(token, editingTask);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      setEditingTask(null);
      flashStatus('Aufgabe aktualisiert.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Aufgabe konnte nicht geändert werden.');
    }
  };

  const resetTask = async (id: string) => {
    if (!token) return;
    try {
      const json = await adminResetTask(token, id);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Aktion fehlgeschlagen.');
    }
  };

  const deleteTask = async (id: string) => {
    if (!token) return;
    try {
      const json = await adminDeleteTask(token, id);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Löschen fehlgeschlagen.');
    }
  };

  const [confirmBulkAction, setConfirmBulkAction] = useState<'reset-helpers' | 'delete-tasks' | 'delete-availability' | null>(null);

  const resetAllHelpers = async () => {
    if (!token) return;
    try {
      const json = await adminResetAllTasks(token);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      setConfirmBulkAction(null);
      flashStatus('Alle Helfer-Einträge zurückgesetzt — alle Aufgaben sind wieder offen.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Zurücksetzen fehlgeschlagen.');
    }
  };

  const deleteAllTasks = async () => {
    if (!token) return;
    try {
      const json = await adminDeleteAllTasks(token);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      setConfirmBulkAction(null);
      flashStatus('Alle Aufgaben und Helfer-Einträge wurden gelöscht.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Löschen fehlgeschlagen.');
    }
  };

  const deleteAllAvailability = async () => {
    if (!token) return;
    try {
      const json = await adminDeleteAllAvailability(token);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      setConfirmBulkAction(null);
      flashStatus('Alle spontanen Helferzeiten wurden gelöscht.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Löschen fehlgeschlagen.');
    }
  };

  const deleteAvailability = async (id: string) => {
    if (!token) return;
    try {
      const json = await adminDeleteAvailability(token, id);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Löschen fehlgeschlagen.');
    }
  };

  const addEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setErrorMsg(null);
    try {
      const json = await adminAddEvent(token, {
        title: newEvtTitle,
        dateLabel: newEvtDate,
        timeLabel: newEvtTime,
        category: newEvtCat,
        location: newEvtLoc,
        description: newEvtDesc,
      });
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      setNewEvtTitle('');
      setNewEvtDate('');
      setNewEvtTime('');
      setNewEvtDesc('');
      flashStatus('Veranstaltung hinzugefügt.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Veranstaltung konnte nicht angelegt werden.');
    }
  };

  const saveEditedEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingEvent) return;
    setErrorMsg(null);
    try {
      const json = await adminUpdateEvent(token, editingEvent);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      setEditingEvent(null);
      flashStatus('Veranstaltung aktualisiert.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Veranstaltung konnte nicht geändert werden.');
    }
  };

  const deleteEvent = async (id: string) => {
    if (!token) return;
    try {
      const json = await adminDeleteEvent(token, id);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Löschen fehlgeschlagen.');
    }
  };

  const addLostFound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setErrorMsg(null);
    try {
      const json = await adminAddLostFound(token, {
        title: newLfTitle,
        category: newLfCat,
        foundLocation: newLfLoc,
        note: newLfNote,
        imageUrl: newLfImage,
      });
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      setNewLfTitle('');
      setNewLfLoc('');
      setNewLfNote('');
      flashStatus('Fundbüro-Eintrag hinzugefügt.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Fundsache konnte nicht gespeichert werden.');
    }
  };

  const saveEditedLost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingLost) return;
    setErrorMsg(null);
    try {
      const json = await adminUpdateLostFound(token, editingLost);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      setEditingLost(null);
      flashStatus('Fundsache aktualisiert.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Fundsache konnte nicht geändert werden.');
    }
  };

  const toggleLostClaimed = async (id: string) => {
    if (!token) return;
    try {
      const json = await adminToggleLostClaimed(token, id);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Aktion fehlgeschlagen.');
    }
  };

  const deleteLostFound = async (id: string) => {
    if (!token) return;
    try {
      const json = await adminDeleteLostFound(token, id);
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Löschen fehlgeschlagen.');
    }
  };

  const toggleTourStatus = async (id: string) => {
    if (!token) return;
    try {
      const json = await adminToggleTourStatus(token, id);
      hydrateDrafts(json.overview);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Aktion fehlgeschlagen.');
    }
  };

  const deleteTourRequest = async (id: string) => {
    if (!token) return;
    try {
      const json = await adminDeleteTourRequest(token, id);
      hydrateDrafts(json.overview);
      flashStatus('Anfrage gelöscht.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Löschen fehlgeschlagen.');
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setErrorMsg(null);
    if (newAdminPassword !== confirmAdminPassword) {
      setErrorMsg('Die beiden neuen Passwörter stimmen nicht überein.');
      return;
    }
    try {
      const json = await changeAdminPassword(token, currentAdminPassword, newAdminPassword);
      if (json.token) {
        setToken(json.token);
      }
      setCurrentAdminPassword('');
      setNewAdminPassword('');
      setConfirmAdminPassword('');
      flashStatus('Vorstands-Passwort geändert. Ältere Sitzungen wurden abgemeldet.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Passwort konnte nicht geändert werden.');
    }
  };

  const handleUploadSettingImage = async (
    field: 'logoUrl' | 'heroInteriorImageUrl' | 'exteriorImageUrl',
    file: File | undefined
  ) => {
    if (!file || !token || !settingsDraft) return;
    setUploadingImageKey(field);
    setErrorMsg(null);
    try {
      const uploadedUrl = await compressAndUploadImage(file, token, {
        maxDim: field === 'logoUrl' ? 512 : 1400,
        preferPng: field === 'logoUrl',
      });
      const updatedSettings: MosqueSettings = { ...settingsDraft, [field]: uploadedUrl };
      setSettingsDraft(updatedSettings);

      const json = await saveAdminConfig(token, {
        settings: updatedSettings,
        banner: bannerDraft,
        iqamaRules: iqamaDraft,
        communityPin: pinDraft,
      });
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      flashStatus('Bild hochgeladen und gespeichert.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bild-Upload fehlgeschlagen.');
    } finally {
      setUploadingImageKey(null);
    }
  };

  const handleResetSettingImage = async (
    field: 'logoUrl' | 'heroInteriorImageUrl' | 'exteriorImageUrl',
    defaultUrl: string
  ) => {
    if (!token || !settingsDraft) return;
    try {
      const updatedSettings: MosqueSettings = { ...settingsDraft, [field]: defaultUrl };
      setSettingsDraft(updatedSettings);
      const json = await saveAdminConfig(token, {
        settings: updatedSettings,
        banner: bannerDraft,
        iqamaRules: iqamaDraft,
        communityPin: pinDraft,
      });
      hydrateDrafts(json.overview);
      onPublicDataUpdate(json.publicPayload);
      flashStatus('Standardbild wiederhergestellt.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Zurücksetzen fehlgeschlagen.');
    }
  };

  const handleUploadLostImage = async (target: 'new' | 'edit', file: File | undefined) => {
    if (!file || !token) return;
    setUploadingImageKey(target === 'new' ? 'lost-new' : 'lost-edit');
    setErrorMsg(null);
    try {
      const uploadedUrl = await compressAndUploadImage(file, token, { maxDim: 1200 });
      if (target === 'new') {
        setNewLfImage(uploadedUrl);
      } else if (editingLost) {
        setEditingLost({ ...editingLost, imageUrl: uploadedUrl });
      }
      flashStatus('Foto hochgeladen.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Foto-Upload fehlgeschlagen.');
    } finally {
      setUploadingImageKey(null);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E2421]/60 backdrop-blur-sm p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-dialog-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl border border-[#E4DDD0] bg-[#FAF7F2] shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E4DDD0] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-[#0F5C46]" aria-hidden="true" />
            <h2 id="admin-dialog-title" className="font-display text-xl font-semibold text-[#1E2421]">
              Vorstand &amp; Hausmeister Dashboard
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {token && (
              <button
                type="button"
                onClick={() => {
                  setToken(null);
                  setOverview(null);
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#D8CFC0] px-3 py-1.5 text-sm font-medium text-[#4F5B55] hover:bg-[#FAF7F2]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Abmelden</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4F5B55] hover:bg-[#FAF7F2]"
              aria-label="Admin-Bereich schließen"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {!token || !overview ? (
            <div className="mx-auto max-w-md py-6">
              <div className="rounded-2xl border border-[#E4DDD0] bg-white p-6">
                <div className="flex items-center gap-2 text-[#0F5C46] font-semibold text-sm">
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>{needsBootstrap ? 'Erstmalige Einrichtung' : 'Geschützter Bereich'}</span>
                </div>
                <h3 className="font-display mt-1 text-2xl font-semibold text-[#1E2421]">
                  {needsBootstrap ? 'Vorstands-Passwort festlegen' : 'Als Vorstand anmelden'}
                </h3>
                <p className="mt-1.5 text-sm text-[#4F5B55]">
                  {needsBootstrap
                    ? 'Es ist noch kein Admin-Passwort hinterlegt. Lege jetzt einmalig ein sicheres Passwort (mind. 6 Zeichen) für Vorstand & Hausmeister fest.'
                    : 'Bitte gib das Vorstands-Passwort ein, um Iqama-Zeiten, Helfer-Kontakte, Events und Fundbüro zu verwalten.'}
                </p>

                <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="admin-password" className="block text-sm font-semibold text-[#1E2421]">
                      {needsBootstrap ? 'Neues Vorstands-Passwort' : 'Vorstands-Passwort'}
                    </label>
                    <input
                      id="admin-password"
                      type="password"
                      required
                      minLength={needsBootstrap ? 6 : 1}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      autoFocus
                      className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3.5 text-base text-[#1E2421] focus:border-[#0F5C46] focus:bg-white focus:outline-none"
                    />
                  </div>

                  {authError && (
                    <p className="text-sm font-medium text-[#991B1B]">{authError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full min-h-[48px] rounded-xl bg-[#0F5C46] px-4 py-2.5 text-base font-semibold text-white hover:bg-[#0A4232] disabled:opacity-60"
                  >
                    {authLoading
                      ? 'Wird geprüft…'
                      : needsBootstrap
                      ? 'Passwort speichern & öffnen'
                      : 'Anmelden'}
                  </button>
                </form>

                {!needsBootstrap && (
                  <p className="mt-4 text-xs text-[#4F5B55] leading-relaxed">
                    Vorstands-Wechsel? Nach dem Anmelden kannst du das Passwort unter{' '}
                    <span className="font-semibold text-[#1E2421]">„Moschee, Logo &amp; Bilder“</span>{' '}
                    jederzeit neu festlegen.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Admin Section Tabs */}
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#EDE6DA] p-1">
                {[
                  { id: 'banner', label: 'Banner & Iqama' },
                  { id: 'tasks', label: 'Helfer & Kontakte' },
                  { id: 'events', label: 'Events, Fundbüro & Anfragen' },
                  { id: 'settings', label: 'Moschee, Logo & Bilder' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSection(t.id as typeof section)}
                    className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                      section === t.id
                        ? 'bg-white text-[#1E2421] shadow-xs'
                        : 'text-[#4F5B55] hover:text-[#1E2421]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {statusMsg && (
                <div className="rounded-xl border border-[#0F5C46]/30 bg-[#E8F3EE] px-4 py-2.5 text-sm font-semibold text-[#0A4232] flex items-center gap-2">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{statusMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-2.5 text-sm font-medium text-[#991B1B]">
                  {errorMsg}
                </div>
              )}

              {/* Section 1: Banner & Iqama */}
              {section === 'banner' && bannerDraft && iqamaDraft && settingsDraft && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-[#E4DDD0] bg-white p-5 space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <h3 className="font-display text-lg font-semibold text-[#1E2421]">
                        Ankündigungs-Banner (Tab Gebetszeiten)
                      </h3>
                      <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#1E2421] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bannerDraft.active}
                          onChange={(e) =>
                            setBannerDraft({ ...bannerDraft, active: e.target.checked })
                          }
                          className="h-5 w-5 accent-[#0F5C46]"
                        />
                        <span>Aktiv anzeigen</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-sm font-semibold text-[#1E2421]">Kategorie</label>
                        <select
                          value={bannerDraft.category}
                          onChange={(e) =>
                            setBannerDraft({
                              ...bannerDraft,
                              category: e.target.value as AnnouncementBanner['category'],
                            })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                        >
                          <option value="jumuah">Jumu’ah-Hinweis</option>
                          <option value="info">Gemeinde-Info</option>
                          <option value="eilmeldung">Eilmeldung</option>
                          <option value="janazah">Janazah</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-sm font-semibold text-[#1E2421]">Überschrift</label>
                        <input
                          type="text"
                          value={bannerDraft.title}
                          onChange={(e) =>
                            setBannerDraft({ ...bannerDraft, title: e.target.value })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-[#1E2421]">Mitteilungstext</label>
                      <textarea
                        rows={2}
                        value={bannerDraft.message}
                        onChange={(e) =>
                          setBannerDraft({ ...bannerDraft, message: e.target.value })
                        }
                        className="mt-1 w-full rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] p-3 text-sm"
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E4DDD0] bg-white p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-display text-lg font-semibold text-[#1E2421]">
                        Iqama-Zeiten &amp; Freitagsgebet
                      </h3>
                      <div className="flex items-center gap-2">
                        <label className="text-sm font-semibold text-[#1E2421]">Jumu’ah:</label>
                        <input
                          type="text"
                          value={settingsDraft.jumuahTime}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, jumuahTime: e.target.value })
                          }
                          className="w-24 min-h-[40px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 font-mono-nums text-sm"
                        />
                      </div>
                    </div>

                    <div className="divide-y divide-[#E4DDD0]">
                      {(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const).map((pKey) => {
                        const rule = iqamaDraft[pKey];
                        return (
                          <div key={pKey} className="py-3 flex flex-wrap items-center justify-between gap-3">
                            <span className="font-semibold text-[#1E2421] w-24">{pKey}</span>
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={rule.mode}
                                onChange={(e) =>
                                  setIqamaDraft({
                                    ...iqamaDraft,
                                    [pKey]: {
                                      ...rule,
                                      mode: e.target.value === 'fixed' ? 'fixed' : 'offset',
                                    },
                                  })
                                }
                                className="min-h-[40px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                              >
                                <option value="offset">Minuten nach Adhan</option>
                                <option value="fixed">Feste Uhrzeit</option>
                              </select>

                              {rule.mode === 'offset' ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm text-[#4F5B55]">+</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={90}
                                    value={rule.offsetMinutes}
                                    onChange={(e) =>
                                      setIqamaDraft({
                                        ...iqamaDraft,
                                        [pKey]: {
                                          ...rule,
                                          offsetMinutes: Number(e.target.value) || 0,
                                        },
                                      })
                                    }
                                    className="w-20 min-h-[40px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 font-mono-nums text-sm"
                                  />
                                  <span className="text-sm text-[#4F5B55]">Min.</span>
                                </div>
                              ) : (
                                <input
                                  type="time"
                                  value={rule.fixedTime}
                                  onChange={(e) =>
                                    setIqamaDraft({
                                      ...iqamaDraft,
                                      [pKey]: { ...rule, fixedTime: e.target.value },
                                    })
                                  }
                                  className="min-h-[40px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 font-mono-nums text-sm"
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={saveConfig}
                      className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#0F5C46] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A4232]"
                    >
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>Banner &amp; Iqama speichern</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Section 2: Helper Tasks & DSGVO Phone Numbers */}
              {section === 'tasks' && (
                <div className="space-y-6">
                  <form onSubmit={addTask} className="rounded-2xl border border-[#E4DDD0] bg-white p-5 space-y-3">
                    <h3 className="font-display text-lg font-semibold text-[#1E2421]">
                      Neue Putz- oder Helferaufgabe anlegen
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder="Aufgabe (z. B. Gebetsteppich saugen)"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm sm:col-span-2"
                      />
                      <select
                        value={newTaskCat}
                        onChange={(e) => setNewTaskCat(e.target.value as AdminTask['category'])}
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                      >
                        <option value="Gebetsraum">Gebetsraum</option>
                        <option value="Wudu & Sanitär">Wudu &amp; Sanitär</option>
                        <option value="Eingang & Schuhe">Eingang &amp; Schuhe</option>
                        <option value="Küche & Hof">Küche &amp; Hof</option>
                        <option value="Sonstiges">Sonstiges</option>
                      </select>
                      <input
                        type="text"
                        required
                        value={newTaskDate}
                        onChange={(e) => setNewTaskDate(e.target.value)}
                        placeholder="Datum (z. B. Freitag, 11.12.)"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                      />
                      <input
                        type="text"
                        required
                        value={newTaskTime}
                        onChange={(e) => setNewTaskTime(e.target.value)}
                        placeholder="Zeitfenster (z. B. 15:00 – 15:30 Uhr)"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                      />
                      <input
                        type="number"
                        min={5}
                        max={180}
                        value={newTaskDuration}
                        onChange={(e) => setNewTaskDuration(Number(e.target.value) || 25)}
                        placeholder="Dauer in Min."
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 font-mono-nums text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0F5C46] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A4232]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Aufgabe hinzufügen</span>
                    </button>
                  </form>

                  <div className="rounded-2xl border border-[#E4DDD0] bg-white p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                      <h3 className="font-display text-lg font-semibold text-[#1E2421]">
                        Aufgaben &amp; Helfer-Telefonnummern (nur Vorstand)
                      </h3>

                      {overview.tasks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmBulkAction('reset-helpers')}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#1E2421] hover:bg-[#EFE9DF]"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-[#0F5C46]" aria-hidden="true" />
                            <span>Alle Helfer zurücksetzen</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBulkAction('delete-tasks')}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Alle Aufgaben löschen</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {confirmBulkAction === 'reset-helpers' && (
                      <div className="mb-4 rounded-xl border border-[#C99A3E]/45 bg-[#FBF6EB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-sm text-[#1E2421]">
                          Alle eingetragenen Mitglieder &amp; Telefonnummern von den Aufgaben entfernen und alles wieder auf <strong>Offen</strong> setzen?
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={resetAllHelpers}
                            className="min-h-[40px] rounded-xl bg-[#0F5C46] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0A4232]"
                          >
                            Ja, zurücksetzen
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBulkAction(null)}
                            className="min-h-[40px] rounded-xl border border-[#D8CFC0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#4F5B55]"
                          >
                            Abbrechen
                          </button>
                        </div>
                      </div>
                    )}

                    {confirmBulkAction === 'delete-tasks' && (
                      <div className="mb-4 rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-sm text-[#991B1B]">
                          Wirklich <strong>alle Aufgaben</strong> inklusive aller Helfer-Einträge unwiderruflich löschen?
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={deleteAllTasks}
                            className="min-h-[40px] rounded-xl bg-[#991B1B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#7F1D1D]"
                          >
                            Ja, alle löschen
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBulkAction(null)}
                            className="min-h-[40px] rounded-xl border border-[#D8CFC0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#4F5B55]"
                          >
                            Abbrechen
                          </button>
                        </div>
                      </div>
                    )}

                    {overview.tasks.length === 0 ? (
                      <p className="text-sm text-[#4F5B55]">Keine Aufgaben vorhanden.</p>
                    ) : (
                      <div className="divide-y divide-[#E4DDD0]">
                        {overview.tasks.map((task) => {
                          const isEditing = editingTask?.id === task.id;
                          return (
                            <div key={task.id} className="py-3 space-y-3">
                              {isEditing && editingTask ? (
                                <form onSubmit={saveEditedTask} className="rounded-xl border border-[#0F5C46]/30 bg-[#FAF7F2] p-3.5 space-y-2.5">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <input
                                      type="text"
                                      required
                                      value={editingTask.title}
                                      onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                                      className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm sm:col-span-2"
                                    />
                                    <select
                                      value={editingTask.category}
                                      onChange={(e) =>
                                        setEditingTask({
                                          ...editingTask,
                                          category: e.target.value as AdminTask['category'],
                                        })
                                      }
                                      className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm"
                                    >
                                      <option value="Gebetsraum">Gebetsraum</option>
                                      <option value="Wudu & Sanitär">Wudu &amp; Sanitär</option>
                                      <option value="Eingang & Schuhe">Eingang &amp; Schuhe</option>
                                      <option value="Küche & Hof">Küche &amp; Hof</option>
                                      <option value="Sonstiges">Sonstiges</option>
                                    </select>
                                    <input
                                      type="text"
                                      required
                                      value={editingTask.dateLabel}
                                      onChange={(e) => setEditingTask({ ...editingTask, dateLabel: e.target.value })}
                                      className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm"
                                    />
                                    <input
                                      type="text"
                                      required
                                      value={editingTask.timeWindow}
                                      onChange={(e) => setEditingTask({ ...editingTask, timeWindow: e.target.value })}
                                      className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm"
                                    />
                                    <input
                                      type="number"
                                      min={5}
                                      max={180}
                                      value={editingTask.durationMinutes}
                                      onChange={(e) =>
                                        setEditingTask({
                                          ...editingTask,
                                          durationMinutes: Number(e.target.value) || 25,
                                        })
                                      }
                                      className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 font-mono-nums text-sm"
                                    />
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="submit"
                                      className="min-h-[38px] rounded-lg bg-[#0F5C46] px-3.5 text-xs font-semibold text-white hover:bg-[#0A4232]"
                                    >
                                      Speichern
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingTask(null)}
                                      className="min-h-[38px] rounded-lg border border-[#D8CFC0] bg-white px-3.5 text-xs font-semibold text-[#4F5B55]"
                                    >
                                      Abbrechen
                                    </button>
                                  </div>
                                </form>
                              ) : (
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                  <div>
                                    <div className="font-semibold text-[#1E2421]">{task.title}</div>
                                    <div className="text-xs text-[#4F5B55]">
                                      {task.category} · {task.dateLabel} · {task.timeWindow} · {task.durationMinutes} Min. · Status: <strong>{task.status}</strong>
                                    </div>
                                    {task.helperFirstName && (
                                      <div className="mt-1 text-sm font-medium text-[#0F5C46]">
                                        Mitglied: {task.helperFirstName} · Tel:{' '}
                                        <span className="font-mono-nums">{task.helperPhone || '—'}</span>
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => setEditingTask({ ...task })}
                                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-[#D8CFC0] px-3 py-1.5 text-xs font-semibold text-[#1E2421] hover:bg-[#FAF7F2]"
                                    >
                                      <Pencil className="h-3.5 w-3.5 text-[#0F5C46]" aria-hidden="true" />
                                      <span>Bearbeiten</span>
                                    </button>
                                    {task.status !== 'open' && (
                                      <button
                                        type="button"
                                        onClick={() => resetTask(task.id)}
                                        className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-[#D8CFC0] px-3 py-1.5 text-xs font-semibold text-[#1E2421] hover:bg-[#FAF7F2]"
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>Mitglied entfernen</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => deleteTask(task.id)}
                                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#B91C1C]/25 text-[#991B1B] hover:bg-[#FEF2F2]"
                                      aria-label="Aufgabe löschen"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[#E4DDD0] bg-white p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                      <h3 className="font-display text-lg font-semibold text-[#1E2421]">
                        Spontane „Freie Zeit“-Einträge mit Telefonnummern
                      </h3>
                      {overview.availability.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setConfirmBulkAction('delete-availability')}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] self-start"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Alle Zeiten löschen</span>
                        </button>
                      )}
                    </div>

                    {confirmBulkAction === 'delete-availability' && (
                      <div className="mb-4 rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-sm text-[#991B1B]">
                          Alle eingetragenen Mitglieder-Zeiten wirklich komplett löschen?
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={deleteAllAvailability}
                            className="min-h-[40px] rounded-xl bg-[#991B1B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#7F1D1D]"
                          >
                            Ja, alle löschen
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBulkAction(null)}
                            className="min-h-[40px] rounded-xl border border-[#D8CFC0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#4F5B55]"
                          >
                            Abbrechen
                          </button>
                        </div>
                      </div>
                    )}

                    {overview.availability.length === 0 ? (
                      <p className="text-sm text-[#4F5B55]">Keine Einträge vorhanden.</p>
                    ) : (
                      <div className="divide-y divide-[#E4DDD0]">
                        {overview.availability.map((slot) => (
                          <div key={slot.id} className="py-3 flex items-center justify-between gap-3">
                            <div>
                              <div className="font-semibold text-[#1E2421]">
                                {slot.helperFirstName} · {slot.weekday}, {slot.timeRange} ({slot.durationMinutes} Min.)
                              </div>
                              <div className="text-sm font-mono-nums text-[#0F5C46]">
                                Tel: {slot.helperPhone}
                              </div>
                              {slot.note && <div className="text-xs text-[#4F5B55]">{slot.note}</div>}
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteAvailability(slot.id)}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#B91C1C]/25 text-[#991B1B] hover:bg-[#FEF2F2]"
                              aria-label="Eintrag löschen"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Section 3: Events, Lost & Found, and Tour Requests */}
              {section === 'events' && (
                <div className="space-y-6">
                  {/* Events */}
                  <div className="rounded-2xl border border-[#E4DDD0] bg-white p-5 space-y-4">
                    <h3 className="font-display text-lg font-semibold text-[#1E2421]">
                      Veranstaltungen verwalten
                    </h3>
                    <form onSubmit={addEvent} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={newEvtTitle}
                        onChange={(e) => setNewEvtTitle(e.target.value)}
                        placeholder="Veranstaltungstitel"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm sm:col-span-2"
                      />
                      <input
                        type="text"
                        required
                        value={newEvtDate}
                        onChange={(e) => setNewEvtDate(e.target.value)}
                        placeholder="Datum (z. B. Sonntag, 27.12.)"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                      />
                      <input
                        type="text"
                        required
                        value={newEvtTime}
                        onChange={(e) => setNewEvtTime(e.target.value)}
                        placeholder="Uhrzeit (z. B. 15:00 – 17:00 Uhr)"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                      />
                      <input
                        type="text"
                        value={newEvtCat}
                        onChange={(e) => setNewEvtCat(e.target.value)}
                        placeholder="Kategorie"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                      />
                      <input
                        type="text"
                        value={newEvtLoc}
                        onChange={(e) => setNewEvtLoc(e.target.value)}
                        placeholder="Ort"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                      />
                      <textarea
                        rows={2}
                        value={newEvtDesc}
                        onChange={(e) => setNewEvtDesc(e.target.value)}
                        placeholder="Kurze Beschreibung"
                        className="rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] p-3 text-sm sm:col-span-2"
                      />
                      <div className="sm:col-span-2">
                        <button
                          type="submit"
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0F5C46] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A4232]"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>Veranstaltung hinzufügen</span>
                        </button>
                      </div>
                    </form>

                    <div className="divide-y divide-[#E4DDD0] pt-2">
                      {overview.events.map((evt) => {
                        const isEditing = editingEvent?.id === evt.id;
                        return (
                          <div key={evt.id} className="py-2.5">
                            {isEditing && editingEvent ? (
                              <form onSubmit={saveEditedEvent} className="rounded-xl border border-[#0F5C46]/30 bg-[#FAF7F2] p-3.5 space-y-2.5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <input
                                    type="text"
                                    required
                                    value={editingEvent.title}
                                    onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}
                                    className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm sm:col-span-2"
                                  />
                                  <input
                                    type="text"
                                    required
                                    value={editingEvent.dateLabel}
                                    onChange={(e) => setEditingEvent({ ...editingEvent, dateLabel: e.target.value })}
                                    className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm"
                                  />
                                  <input
                                    type="text"
                                    required
                                    value={editingEvent.timeLabel}
                                    onChange={(e) => setEditingEvent({ ...editingEvent, timeLabel: e.target.value })}
                                    className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm"
                                  />
                                  <input
                                    type="text"
                                    value={editingEvent.category}
                                    onChange={(e) => setEditingEvent({ ...editingEvent, category: e.target.value })}
                                    className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm"
                                  />
                                  <input
                                    type="text"
                                    value={editingEvent.location}
                                    onChange={(e) => setEditingEvent({ ...editingEvent, location: e.target.value })}
                                    className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm"
                                  />
                                  <textarea
                                    rows={2}
                                    value={editingEvent.description}
                                    onChange={(e) => setEditingEvent({ ...editingEvent, description: e.target.value })}
                                    className="rounded-lg border border-[#D8CFC0] bg-white p-2.5 text-sm sm:col-span-2"
                                  />
                                  <div className="flex items-center gap-2 sm:col-span-2">
                                    <label className="text-xs font-semibold text-[#4F5B55]">Zusagen-Zähler:</label>
                                    <input
                                      type="number"
                                      min={0}
                                      value={editingEvent.rsvpCount}
                                      onChange={(e) =>
                                        setEditingEvent({ ...editingEvent, rsvpCount: Math.max(0, Number(e.target.value) || 0) })
                                      }
                                      className="w-24 min-h-[38px] rounded-lg border border-[#D8CFC0] bg-white px-2.5 font-mono-nums text-sm"
                                    />
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="submit"
                                    className="min-h-[38px] rounded-lg bg-[#0F5C46] px-3.5 text-xs font-semibold text-white hover:bg-[#0A4232]"
                                  >
                                    Speichern
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingEvent(null)}
                                    className="min-h-[38px] rounded-lg border border-[#D8CFC0] bg-white px-3.5 text-xs font-semibold text-[#4F5B55]"
                                  >
                                    Abbrechen
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <div className="flex items-center justify-between gap-3">
                                <div>
                                  <div className="font-semibold text-[#1E2421]">{evt.title}</div>
                                  <div className="text-xs text-[#4F5B55]">
                                    {evt.dateLabel} · {evt.timeLabel} · {evt.location} · {evt.rsvpCount} Zusagen
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setEditingEvent({ ...evt })}
                                    className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-[#D8CFC0] px-3 py-1.5 text-xs font-semibold text-[#1E2421] hover:bg-[#FAF7F2]"
                                  >
                                    <Pencil className="h-3.5 w-3.5 text-[#0F5C46]" aria-hidden="true" />
                                    <span>Bearbeiten</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteEvent(evt.id)}
                                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#B91C1C]/25 text-[#991B1B] hover:bg-[#FEF2F2]"
                                    aria-label="Veranstaltung löschen"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Lost & Found */}
                  <div className="rounded-2xl border border-[#E4DDD0] bg-white p-5 space-y-4">
                    <h3 className="font-display text-lg font-semibold text-[#1E2421]">
                      Fundbüro-Einträge verwalten
                    </h3>
                    <form onSubmit={addLostFound} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={newLfTitle}
                        onChange={(e) => setNewLfTitle(e.target.value)}
                        placeholder="Gegenstand (z. B. Schwarzer Regenschirm)"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                      />
                      <input
                        type="text"
                        required
                        value={newLfLoc}
                        onChange={(e) => setNewLfLoc(e.target.value)}
                        placeholder="Fundort (z. B. Schuhregal links)"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                      />
                      <input
                        type="text"
                        value={newLfCat}
                        onChange={(e) => setNewLfCat(e.target.value)}
                        placeholder="Kategorie (z. B. Alltag / Wertsachen)"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                      />
                      <select
                        value={
                          SAMPLE_LOST_IMAGES.some((s) => s.url === newLfImage) ? newLfImage : 'custom'
                        }
                        onChange={(e) => {
                          if (e.target.value !== 'custom') setNewLfImage(e.target.value);
                        }}
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                      >
                        {SAMPLE_LOST_IMAGES.map((img) => (
                          <option key={img.url} value={img.url}>
                            Vorlage: {img.label}
                          </option>
                        ))}
                        {!SAMPLE_LOST_IMAGES.some((s) => s.url === newLfImage) && (
                          <option value="custom">Eigenes Foto / URL aktiv</option>
                        )}
                      </select>

                      <div className="sm:col-span-2 rounded-xl border border-[#E4DDD0] bg-[#FAF7F2] p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                        <img
                          src={newLfImage}
                          alt="Vorschau Fundsache"
                          className="h-16 w-20 rounded-lg object-cover border border-[#D8CFC0] bg-white shrink-0"
                        />
                        <div className="flex-1 flex flex-col sm:flex-row gap-2 min-w-0">
                          <label className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#0F5C46] bg-[#E8F3EE] px-3.5 py-2 text-xs font-semibold text-[#0F5C46] hover:bg-[#D5EBE0] cursor-pointer whitespace-nowrap">
                            <Upload className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {uploadingImageKey === 'lost-new' ? 'Lädt hoch…' : 'Eigenes Foto hochladen'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="sr-only"
                              disabled={uploadingImageKey === 'lost-new'}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                void handleUploadLostImage('new', file);
                              }}
                            />
                          </label>
                          <input
                            type="text"
                            value={newLfImage}
                            onChange={(e) => setNewLfImage(e.target.value)}
                            placeholder="oder Bild-URL eingeben"
                            className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-[#D8CFC0] bg-white px-3 text-xs"
                          />
                        </div>
                      </div>

                      <input
                        type="text"
                        value={newLfNote}
                        onChange={(e) => setNewLfNote(e.target.value)}
                        placeholder="Abholhinweis (optional)"
                        className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm sm:col-span-2"
                      />
                      <div className="sm:col-span-2">
                        <button
                          type="submit"
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0F5C46] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A4232]"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>Fundsache hinzufügen</span>
                        </button>
                      </div>
                    </form>

                    <div className="divide-y divide-[#E4DDD0] pt-2">
                      {overview.lostFound.map((item) => {
                        const isEditing = editingLost?.id === item.id;
                        return (
                          <div key={item.id} className="py-2.5">
                            {isEditing && editingLost ? (
                              <form onSubmit={saveEditedLost} className="rounded-xl border border-[#0F5C46]/30 bg-[#FAF7F2] p-3.5 space-y-2.5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <input
                                    type="text"
                                    required
                                    value={editingLost.title}
                                    onChange={(e) => setEditingLost({ ...editingLost, title: e.target.value })}
                                    className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm"
                                  />
                                  <input
                                    type="text"
                                    required
                                    value={editingLost.foundLocation}
                                    onChange={(e) =>
                                      setEditingLost({ ...editingLost, foundLocation: e.target.value })
                                    }
                                    className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm"
                                  />
                                  <input
                                    type="text"
                                    value={editingLost.category}
                                    onChange={(e) => setEditingLost({ ...editingLost, category: e.target.value })}
                                    className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm"
                                  />
                                  <input
                                    type="text"
                                    value={editingLost.foundDate}
                                    onChange={(e) => setEditingLost({ ...editingLost, foundDate: e.target.value })}
                                    className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm"
                                  />
                                  <input
                                    type="text"
                                    value={editingLost.note || ''}
                                    onChange={(e) => setEditingLost({ ...editingLost, note: e.target.value })}
                                    placeholder="Abholhinweis"
                                    className="min-h-[40px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-sm sm:col-span-2"
                                  />
                                  <div className="sm:col-span-2 rounded-lg border border-[#D8CFC0] bg-white p-2.5 flex flex-col sm:flex-row sm:items-center gap-3">
                                    <img
                                      src={editingLost.imageUrl}
                                      alt={editingLost.title}
                                      className="h-14 w-16 rounded-md object-cover border border-[#E4DDD0] shrink-0"
                                    />
                                    <div className="flex-1 flex flex-col gap-2 min-w-0">
                                      <div className="flex flex-wrap gap-2">
                                        <label className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#0F5C46] bg-[#E8F3EE] px-3 text-xs font-semibold text-[#0F5C46] hover:bg-[#D5EBE0] cursor-pointer">
                                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                                          <span>
                                            {uploadingImageKey === 'lost-edit' ? 'Lädt hoch…' : 'Neues Foto hochladen'}
                                          </span>
                                          <input
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp"
                                            className="sr-only"
                                            disabled={uploadingImageKey === 'lost-edit'}
                                            onChange={(e) => {
                                              const file = e.target.files?.[0];
                                              e.target.value = '';
                                              void handleUploadLostImage('edit', file);
                                            }}
                                          />
                                        </label>
                                        <select
                                          value={
                                            SAMPLE_LOST_IMAGES.some((s) => s.url === editingLost.imageUrl)
                                              ? editingLost.imageUrl
                                              : 'custom'
                                          }
                                          onChange={(e) => {
                                            if (e.target.value !== 'custom') {
                                              setEditingLost({ ...editingLost, imageUrl: e.target.value });
                                            }
                                          }}
                                          className="min-h-[38px] rounded-lg border border-[#D8CFC0] bg-[#FAF7F2] px-2.5 text-xs"
                                        >
                                          {SAMPLE_LOST_IMAGES.map((img) => (
                                            <option key={img.url} value={img.url}>
                                              Vorlage: {img.label}
                                            </option>
                                          ))}
                                          {!SAMPLE_LOST_IMAGES.some((s) => s.url === editingLost.imageUrl) && (
                                            <option value="custom">Eigenes Foto aktiv</option>
                                          )}
                                        </select>
                                      </div>
                                      <input
                                        type="text"
                                        value={editingLost.imageUrl}
                                        onChange={(e) =>
                                          setEditingLost({ ...editingLost, imageUrl: e.target.value })
                                        }
                                        placeholder="Bild-URL"
                                        className="min-h-[36px] rounded-lg border border-[#D8CFC0] bg-[#FAF7F2] px-2.5 text-xs"
                                      />
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="submit"
                                    className="min-h-[38px] rounded-lg bg-[#0F5C46] px-3.5 text-xs font-semibold text-white hover:bg-[#0A4232]"
                                  >
                                    Speichern
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingLost(null)}
                                    className="min-h-[38px] rounded-lg border border-[#D8CFC0] bg-white px-3.5 text-xs font-semibold text-[#4F5B55]"
                                  >
                                    Abbrechen
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="flex items-center gap-3 min-w-0">
                                  <img
                                    src={item.imageUrl}
                                    alt={item.title}
                                    className="h-11 w-12 rounded-lg object-cover border border-[#E4DDD0] bg-[#FAF7F2] shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-semibold text-[#1E2421] truncate">
                                      {item.title} {item.claimed ? '(Abgeholt)' : ''}
                                    </div>
                                    <div className="text-xs text-[#4F5B55]">
                                      {item.category} · {item.foundLocation} · {item.foundDate}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setEditingLost({ ...item })}
                                    className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-[#D8CFC0] px-3 text-xs font-semibold text-[#1E2421] hover:bg-[#FAF7F2]"
                                  >
                                    <Pencil className="h-3.5 w-3.5 text-[#0F5C46]" aria-hidden="true" />
                                    <span>Bearbeiten</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleLostClaimed(item.id)}
                                    className="min-h-[38px] rounded-xl border border-[#D8CFC0] px-3 text-xs font-semibold text-[#1E2421] hover:bg-[#FAF7F2]"
                                  >
                                    {item.claimed ? 'Wieder aktivieren' : 'Als abgeholt markieren'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteLostFound(item.id)}
                                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[#B91C1C]/25 text-[#991B1B] hover:bg-[#FEF2F2]"
                                    aria-label="Fundsache löschen"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tour Requests */}
                  <div className="rounded-2xl border border-[#E4DDD0] bg-white p-5">
                    <h3 className="font-display text-lg font-semibold text-[#1E2421] mb-3">
                      Eingegangene Moscheeführungs-Anfragen
                    </h3>
                    {overview.tourRequests.length === 0 ? (
                      <p className="text-sm text-[#4F5B55]">Noch keine Anfragen eingegangen.</p>
                    ) : (
                      <div className="divide-y divide-[#E4DDD0]">
                        {overview.tourRequests.map((tr) => (
                          <div key={tr.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-[#1E2421]">
                                {tr.nameOrGroup} ({tr.groupSize} Pers.)
                              </div>
                              <div className="text-sm text-[#0F5C46]">
                                Kontakt: {tr.contact} · Termin: {tr.preferredDate}
                              </div>
                              {tr.message && <p className="text-sm text-[#4F5B55] mt-1">{tr.message}</p>}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => toggleTourStatus(tr.id)}
                                className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold shrink-0 ${
                                  tr.status === 'beantwortet'
                                    ? 'bg-[#E8F3EE] text-[#0F5C46]'
                                    : 'bg-[#FBF6EB] text-[#8C651B] border border-[#C99A3E]/40'
                                }`}
                              >
                                {tr.status === 'beantwortet' ? 'Beantwortet ✓' : 'Neu — als erledigt markieren'}
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteTourRequest(tr.id)}
                                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-[#B91C1C]/25 text-[#991B1B] hover:bg-[#FEF2F2]"
                                aria-label="Anfrage löschen"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Section 4: Mosque Settings, Logo & Images, and 4-Digit Community PIN */}
              {section === 'settings' && settingsDraft && (
                <div className="space-y-6">
                  {/* Logo & App Images Card */}
                  <div className="rounded-2xl border border-[#E4DDD0] bg-white p-5 space-y-4">
                    <div className="flex items-center gap-2">
                      <ImageIcon className="h-5 w-5 text-[#0F5C46]" aria-hidden="true" />
                      <h3 className="font-display text-lg font-semibold text-[#1E2421]">
                        Moschee-Logo &amp; App-Bilder ändern
                      </h3>
                    </div>
                    <p className="text-sm text-[#4F5B55]">
                      Lade eigene Fotos oder das Logo direkt hoch (PNG, JPG oder WebP) oder trage eine Bild-URL ein.
                    </p>

                    <div className="grid grid-cols-1 gap-4">
                      {[
                        {
                          key: 'logoUrl' as const,
                          label: 'Moschee-Logo (Kopfzeile oben links)',
                          defaultUrl: DEFAULT_LOGO_URL,
                          value: settingsDraft.logoUrl || DEFAULT_LOGO_URL,
                          isSquare: true,
                        },
                        {
                          key: 'heroInteriorImageUrl' as const,
                          label: 'Titelbild (Tab „Entdecken & Gäste“)',
                          defaultUrl: DEFAULT_HERO_IMAGE_URL,
                          value: settingsDraft.heroInteriorImageUrl || DEFAULT_HERO_IMAGE_URL,
                          isSquare: false,
                        },
                        {
                          key: 'exteriorImageUrl' as const,
                          label: 'Außenansicht-Bild (Tab „Gemeinde & Info“)',
                          defaultUrl: DEFAULT_EXTERIOR_IMAGE_URL,
                          value: settingsDraft.exteriorImageUrl || DEFAULT_EXTERIOR_IMAGE_URL,
                          isSquare: false,
                        },
                      ].map((media) => (
                        <div
                          key={media.key}
                          className="rounded-xl border border-[#E4DDD0] bg-[#FAF7F2] p-4 flex flex-col sm:flex-row sm:items-center gap-4"
                        >
                          <img
                            src={media.value}
                            alt={media.label}
                            className={`rounded-xl border border-[#D8CFC0] bg-white object-cover shrink-0 ${
                              media.isSquare ? 'h-16 w-16' : 'h-20 w-32'
                            }`}
                          />
                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="text-sm font-semibold text-[#1E2421]">{media.label}</div>
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F5C46] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0A4232] cursor-pointer">
                                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {uploadingImageKey === media.key
                                    ? 'Lädt hoch…'
                                    : media.isSquare
                                    ? 'Logo hochladen'
                                    : 'Bild hochladen'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  className="sr-only"
                                  disabled={uploadingImageKey === media.key}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    void handleUploadSettingImage(media.key, file);
                                  }}
                                />
                              </label>
                              {media.value !== media.defaultUrl && (
                                <button
                                  type="button"
                                  onClick={() => void handleResetSettingImage(media.key, media.defaultUrl)}
                                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-white px-3 py-1.5 text-xs font-semibold text-[#4F5B55] hover:bg-[#EFE9DF]"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Standard</span>
                                </button>
                              )}
                            </div>
                            <input
                              type="text"
                              value={settingsDraft[media.key] || ''}
                              onChange={(e) =>
                                setSettingsDraft({ ...settingsDraft, [media.key]: e.target.value })
                              }
                              placeholder="Bild-URL oder Pfad"
                              className="w-full min-h-[38px] rounded-lg border border-[#D8CFC0] bg-white px-3 text-xs text-[#4F5B55]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E4DDD0] bg-white p-5 space-y-4">
                    <h3 className="font-display text-lg font-semibold text-[#1E2421]">
                      Moschee-Daten, Anfahrt, Spendenkonto &amp; Gemeinde-PIN
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-[#1E2421]">Moscheename</label>
                        <input
                          type="text"
                          value={settingsDraft.mosqueName}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, mosqueName: e.target.value })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-[#1E2421]">
                          Stadt / PLZ für Gebetszeiten (Aladhan)
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.cityQuery}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, cityQuery: e.target.value })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-[#1E2421]">
                          4-stelliger Gemeinde-PIN (Helferplan)
                        </label>
                        <input
                          type="text"
                          maxLength={4}
                          value={pinDraft}
                          onChange={(e) => setPinDraft(e.target.value.replace(/[^\d]/g, ''))}
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 font-mono-nums text-base font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-[#1E2421]">
                          Koordinator WhatsApp-Nummer (mit 49…)
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.coordinatorWhatsapp}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              coordinatorWhatsapp: e.target.value,
                            })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 font-mono-nums text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-sm font-semibold text-[#1E2421]">Adresse</label>
                        <input
                          type="text"
                          value={settingsDraft.address}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, address: e.target.value })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-sm font-semibold text-[#1E2421]">ÖPNV &amp; Anfahrtshinweise</label>
                        <textarea
                          rows={2}
                          value={settingsDraft.transitInfo}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, transitInfo: e.target.value })
                          }
                          className="mt-1 w-full rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] p-3 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-sm font-semibold text-[#1E2421]">Parkmöglichkeiten</label>
                        <textarea
                          rows={2}
                          value={settingsDraft.parkingInfo}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, parkingInfo: e.target.value })
                          }
                          className="mt-1 w-full rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] p-3 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-[#1E2421]">Breitengrad (Qibla)</label>
                        <input
                          type="number"
                          step="0.0001"
                          value={settingsDraft.latitude}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, latitude: Number(e.target.value) })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 font-mono-nums text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-[#1E2421]">Längengrad (Qibla)</label>
                        <input
                          type="number"
                          step="0.0001"
                          value={settingsDraft.longitude}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, longitude: Number(e.target.value) })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 font-mono-nums text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-[#1E2421]">Kontoinhaber</label>
                        <input
                          type="text"
                          value={settingsDraft.accountHolder}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, accountHolder: e.target.value })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-[#1E2421]">Bankname</label>
                        <input
                          type="text"
                          value={settingsDraft.bankName}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, bankName: e.target.value })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-[#1E2421]">Vereins-IBAN</label>
                        <input
                          type="text"
                          value={settingsDraft.iban}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, iban: e.target.value })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 font-mono-nums text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-[#1E2421]">PayPal / Spenden-Link</label>
                        <input
                          type="url"
                          value={settingsDraft.paypalUrl}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, paypalUrl: e.target.value })
                          }
                          className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3 text-sm"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={saveConfig}
                      className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#0F5C46] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A4232]"
                    >
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>Einstellungen &amp; PIN speichern</span>
                    </button>
                  </div>

                  {usesEnvPasscode ? (
                    <div className="rounded-2xl border border-[#C99A3E]/35 bg-[#FBF6EB] p-5 space-y-1.5">
                      <h3 className="font-display text-lg font-semibold text-[#1E2421]">
                        Vorstands-Passwort ändern
                      </h3>
                      <p className="text-sm text-[#6E5015]">
                        Das Vorstands-Passwort wird aktuell über die Server-Einstellung{' '}
                        <span className="font-mono-nums font-semibold">ADMIN_PASSCODE</span> vorgegeben
                        und kann dort für einen neuen Vorstand direkt angepasst werden.
                      </p>
                    </div>
                  ) : (
                    <form
                      onSubmit={handleChangeAdminPassword}
                      className="rounded-2xl border border-[#E4DDD0] bg-white p-5 space-y-4"
                    >
                      <div>
                        <h3 className="font-display text-lg font-semibold text-[#1E2421]">
                          Vorstands-Passwort ändern (z. B. bei Vorstands-Wechsel)
                        </h3>
                        <p className="mt-1 text-sm text-[#4F5B55]">
                          Gib das aktuelle Passwort ein und lege ein neues fest. Alle bisherigen Sitzungen
                          auf anderen Geräten werden dabei automatisch abgemeldet.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="password"
                          required
                          value={currentAdminPassword}
                          onChange={(e) => setCurrentAdminPassword(e.target.value)}
                          placeholder="Aktuelles Passwort"
                          className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3.5 text-sm"
                        />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={newAdminPassword}
                          onChange={(e) => setNewAdminPassword(e.target.value)}
                          placeholder="Neues Passwort (mind. 6 Zeichen)"
                          className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3.5 text-sm"
                        />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={confirmAdminPassword}
                          onChange={(e) => setConfirmAdminPassword(e.target.value)}
                          placeholder="Neues Passwort wiederholen"
                          className="min-h-[44px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3.5 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#0F5C46] bg-[#E8F3EE] px-4 py-2 text-sm font-semibold text-[#0F5C46] hover:bg-[#D5EBE0]"
                      >
                        <KeyRound className="h-4 w-4" aria-hidden="true" />
                        <span>Passwort aktualisieren</span>
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
