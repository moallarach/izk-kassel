import React, { useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {
  addAvailabilitySlot,
  claimHelperTask,
  completeHelperTask,
  verifyCommunityPin,
} from '../lib/api';
import type { BootstrapPayload, PublicAvailabilitySlot, PublicTask } from '../types';

interface HelperScheduleTabProps {
  tasks: PublicTask[];
  availability: PublicAvailabilitySlot[];
  coordinatorWhatsapp: string;
  onDataUpdate: (payload: BootstrapPayload) => void;
}

const PIN_STORAGE_KEY = 'alnoor_community_pin_v1';

const MOSQUE_CLEANING_HADITHS = [
  {
    text: 'Eine Frau pflegte die Moschee reinzuhalten. Als sie starb, fragte der Prophet (ﷺ) nach ihr, ging zu ihrem Grab und betete für sie — ein Zeichen der hohen Wertschätzung für alle, die das Haus Allahs sauber halten.',
    source: 'Überliefert bei Sahih al-Bukhari & Sahih Muslim',
  },
  {
    text: '„Reinlichkeit (at-Tahur) ist die Hälfte des Glaubens.“',
    source: 'Sahih Muslim (223)',
  },
  {
    text: '„Ein lästiges Hindernis vom Weg zu entfernen, ist eine Sadaqah (Spende).“',
    source: 'Sahih al-Bukhari & Sahih Muslim',
  },
];

export const HelperScheduleTab: React.FC<HelperScheduleTabProps> = ({
  tasks,
  availability,
  coordinatorWhatsapp,
  onDataUpdate,
}) => {
  const [savedPin, setSavedPin] = useState<string>(() => {
    try {
      return localStorage.getItem(PIN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [filter, setFilter] = useState<'all' | 'open' | 'claimed' | 'done'>('all');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  // Claim modal state
  const [claimTask, setClaimTask] = useState<PublicTask | null>(null);
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Free time modal state
  const [availModalOpen, setAvailModalOpen] = useState(false);
  const [availWeekday, setAvailWeekday] = useState('Freitag');
  const [availTimeRange, setAvailTimeRange] = useState('16:00 – 17:00 Uhr');
  const [availDuration, setAvailDuration] = useState(45);
  const [availName, setAvailName] = useState('');
  const [availPhone, setAvailPhone] = useState('');
  const [availNote, setAvailNote] = useState('');

  // WhatsApp confirmation banner after claiming
  const [recentClaimed, setRecentClaimed] = useState<{
    task: PublicTask;
    helperFirstName: string;
  } | null>(null);

  // Hadith display after completing a task
  const [completedHadithIndex, setCompletedHadithIndex] = useState<number | null>(null);

  const ensurePinThen = (action: () => void) => {
    if (/^\d{4}$/.test(savedPin)) {
      action();
      return;
    }
    setPinInput('');
    setPinError(null);
    setPendingAction(() => action);
    setPinModalOpen(true);
  };

  const handlePinVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const cleaned = pinInput.trim();
    if (!/^\d{4}$/.test(cleaned)) {
      setPinError('Bitte genau 4 Ziffern eingeben.');
      return;
    }
    try {
      const result = await verifyCommunityPin(cleaned);
      if (!result.valid) {
        setPinError(result.error || 'PIN stimmt nicht. Bitte beim Vorstand erfragen.');
        return;
      }
      setSavedPin(cleaned);
      try {
        localStorage.setItem(PIN_STORAGE_KEY, cleaned);
      } catch {
        // ignore storage errors
      }
      setPinModalOpen(false);
      const act = pendingAction;
      setPendingAction(null);
      if (act) act();
    } catch {
      setPinError('Verbindung fehlgeschlagen. Bitte später erneut versuchen.');
    }
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimTask) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const json = await claimHelperTask({
        pin: savedPin,
        taskId: claimTask.id,
        firstName: firstName.trim(),
        phone: phone.trim(),
      });
      onDataUpdate(json.payload);
      setRecentClaimed({ task: claimTask, helperFirstName: firstName.trim() });
      setClaimTask(null);
      setFirstName('');
      setPhone('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Konnte Aufgabe nicht eintragen.';
      if (msg.includes('PIN')) {
        setSavedPin('');
        localStorage.removeItem(PIN_STORAGE_KEY);
      }
      setActionError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteTask = async (task: PublicTask, activePin: string) => {
    setActionError(null);
    try {
      const json = await completeHelperTask({
        pin: activePin,
        taskId: task.id,
      });
      onDataUpdate(json.payload);
      setCompletedHadithIndex((prev) =>
        prev === null ? 0 : (prev + 1) % MOSQUE_CLEANING_HADITHS.length
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Status konnte nicht aktualisiert werden.';
      if (msg.includes('PIN')) {
        setSavedPin('');
        localStorage.removeItem(PIN_STORAGE_KEY);
      }
      setActionError(msg);
    }
  };

  const handleAvailabilitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setActionError(null);
    try {
      const json = await addAvailabilitySlot({
        pin: savedPin,
        weekday: availWeekday,
        timeRange: availTimeRange.trim(),
        durationMinutes: availDuration,
        firstName: availName.trim(),
        phone: availPhone.trim(),
        note: availNote.trim(),
      });
      onDataUpdate(json.payload);
      setAvailModalOpen(false);
      setAvailName('');
      setAvailPhone('');
      setAvailNote('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Konnte freie Zeit nicht speichern.';
      if (msg.includes('PIN')) {
        setSavedPin('');
        localStorage.removeItem(PIN_STORAGE_KEY);
      }
      setActionError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredTasks = tasks.filter((t) => (filter === 'all' ? true : t.status === filter));
  const openCount = tasks.filter((t) => t.status === 'open').length;

  const buildWhatsappUrl = (task: PublicTask, helperName: string) => {
    const cleanPhone = coordinatorWhatsapp.replace(/[^\d]/g, '');
    const msg = `Assalamu alaikum! Ich (${helperName}) habe im Helferplan die Aufgabe „${task.title}“ am ${task.dateLabel} (${task.timeWindow}) übernommen.`;
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Action */}
      <section className="rounded-3xl border border-[#E4DDD0] bg-white p-5 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm text-[#0F5C46] font-semibold">
              <HeartHandshake className="h-4 w-4" aria-hidden="true" />
              <span>Gemeinsam für ein sauberes Haus Allahs</span>
            </div>
            <h1 className="font-display mt-1 text-2xl sm:text-3xl font-semibold text-[#1E2421]">
              Mitmachen &amp; Sauberkeit
            </h1>
            <p className="mt-1.5 text-base text-[#4F5B55]">
              Aktuell <strong className="font-mono-nums text-[#1E2421]">{openCount}</strong>{' '}
              {openCount === 1 ? 'offene Aufgabe' : 'offene Aufgaben'} diese Woche · Handynummern sind DSGVO-konform nur für den Vorstand sichtbar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() =>
                ensurePinThen(() => {
                  setActionError(null);
                  setAvailModalOpen(true);
                })
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F5C46] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0A4232] whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Freie Zeit eintragen</span>
            </button>
            <div className="text-xs text-[#4F5B55] flex items-center gap-2 px-2">
              <Lock className="h-3.5 w-3.5 text-[#B88933]" aria-hidden="true" />
              <span>
                {savedPin ? 'Gemeinde-PIN gespeichert' : '4-stelliger Gemeinde-PIN aktiv'}
              </span>
              {savedPin && (
                <button
                  type="button"
                  onClick={() => {
                    setSavedPin('');
                    try {
                      localStorage.removeItem(PIN_STORAGE_KEY);
                    } catch {
                      // ignore
                    }
                  }}
                  className="underline text-[#0F5C46] hover:text-[#0A4232] min-h-[36px] px-1"
                >
                  PIN zurücksetzen
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Post-Claim WhatsApp Confirmation Card */}
      {recentClaimed && (
        <section
          aria-live="polite"
          className="rounded-2xl border border-[#0F5C46]/30 bg-[#E8F3EE] p-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-[#0A4232]">
                JazakAllahu khairan, {recentClaimed.helperFirstName}!
              </h2>
              <p className="mt-1 text-sm sm:text-base text-[#1E2421]">
                Du bist für „{recentClaimed.task.title}“ ({recentClaimed.task.dateLabel}) eingetragen. Bitte kurz dem Koordinator Bescheid geben:
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={buildWhatsappUrl(recentClaimed.task, recentClaimed.helperFirstName)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F5C46] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0A4232] whitespace-nowrap"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Per WhatsApp dem Koordinator bestätigen</span>
              </a>
              <button
                type="button"
                onClick={() => setRecentClaimed(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4F5B55] hover:bg-white/60"
                aria-label="Hinweis schließen"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Hadith Celebration Card upon Task Completion */}
      {completedHadithIndex !== null && (
        <section
          aria-live="polite"
          className="rounded-2xl border border-[#C99A3E]/45 bg-[#FBF6EB] p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <Sparkles className="h-5 w-5 text-[#B88933] mt-1 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#8C651B]">
                  Möge Allah deine Mühe reichlich belohnen
                </div>
                <p className="mt-1.5 text-base sm:text-lg font-medium leading-relaxed text-[#1E2421]">
                  {MOSQUE_CLEANING_HADITHS[completedHadithIndex].text}
                </p>
                <p className="mt-1 text-sm text-[#4F5B55]">
                  — {MOSQUE_CLEANING_HADITHS[completedHadithIndex].source}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCompletedHadithIndex(null)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4F5B55] hover:bg-white/60 shrink-0"
              aria-label="Hadith schließen"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </section>
      )}

      {actionError && (
        <div className="rounded-2xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]">
          {actionError}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#EDE6DA] p-1">
          {[
            { id: 'all', label: 'Alle' },
            { id: 'open', label: 'Offen' },
            { id: 'claimed', label: 'Übernommen' },
            { id: 'done', label: 'Erledigt' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-[#1E2421] shadow-xs'
                  : 'text-[#4F5B55] hover:text-[#1E2421]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Task Schedule List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredTasks.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-[#E4DDD0] bg-white p-8 text-center text-base text-[#4F5B55]">
            Keine Aufgaben in dieser Ansicht vorhanden.
          </div>
        ) : (
          filteredTasks.map((task) => {
            const isOpen = task.status === 'open';
            const isClaimed = task.status === 'claimed';
            const isDone = task.status === 'done';

            return (
              <article
                key={task.id}
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isDone
                    ? 'border-[#E4DDD0] bg-[#F5F2EC]'
                    : 'border-[#E4DDD0] bg-white'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4F5B55]">
                    <span>
                      {task.category} · <span className="font-mono-nums">ca. {task.durationMinutes} Min.</span>
                    </span>
                    <span
                      className={`font-semibold ${
                        isOpen
                          ? 'text-[#8C651B]'
                          : isClaimed
                          ? 'text-[#0F5C46]'
                          : 'text-[#4F5B55]'
                      }`}
                    >
                      {isOpen && 'Offen'}
                      {isClaimed && `Übernommen von ${task.helperFirstName || 'Helfer'}`}
                      {isDone && 'Erledigt ✓'}
                    </span>
                  </div>

                  <h3 className="mt-2 text-lg font-semibold text-[#1E2421]">
                    {task.title}
                  </h3>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#4F5B55]">
                    <span>{task.dateLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono-nums">
                      <Clock className="h-3.5 w-3.5 text-[#0F5C46]" aria-hidden="true" />
                      {task.timeWindow}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E4DDD0]/70">
                  {isOpen && (
                    <button
                      type="button"
                      onClick={() =>
                        ensurePinThen(() => {
                          setActionError(null);
                          setClaimTask(task);
                        })
                      }
                      className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F5C46] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A4232] whitespace-nowrap"
                    >
                      <UserCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Aufgabe übernehmen</span>
                    </button>
                  )}

                  {isClaimed && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          ensurePinThen(() => {
                            const pin = localStorage.getItem(PIN_STORAGE_KEY) || savedPin;
                            handleCompleteTask(task, pin);
                          })
                        }
                        className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[#0F5C46] bg-[#E8F3EE] px-4 py-2 text-sm font-semibold text-[#0F5C46] hover:bg-[#D5EBE0] whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Als erledigt abhaken</span>
                      </button>
                      <a
                        href={buildWhatsappUrl(task, task.helperFirstName || 'Helfer')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3.5 py-2 text-sm font-medium text-[#1E2421] hover:bg-[#EFE9DF] whitespace-nowrap"
                      >
                        <MessageCircle className="h-4 w-4 text-[#0F5C46]" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                    </>
                  )}

                  {isDone && (
                    <div className="min-h-[44px] flex items-center gap-2 text-sm font-medium text-[#0F5C46]">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>
                        Erledigt{task.helperFirstName ? ` durch ${task.helperFirstName}` : ''} — BarakAllahu fikum
                      </span>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Community Availability Slots */}
      <section aria-labelledby="avail-heading" className="rounded-3xl border border-[#E4DDD0] bg-white p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 id="avail-heading" className="font-display text-xl sm:text-2xl font-semibold text-[#1E2421]">
              Spontane Helferzeiten diese Woche
            </h2>
            <p className="text-sm text-[#4F5B55]">
              Mitglieder, die flexibel 30–60 Min. mit anpacken können (Kontakt nur für Koordinator sichtbar).
            </p>
          </div>
          <button
            type="button"
            onClick={() => ensurePinThen(() => setAvailModalOpen(true))}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#0F5C46]/30 bg-[#E8F3EE] px-4 py-2 text-sm font-semibold text-[#0F5C46] hover:bg-[#D7EBE2] whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            <span>Zeit anbieten</span>
          </button>
        </div>

        {availability.length === 0 ? (
          <p className="text-sm text-[#4F5B55]">Noch keine freien Zeiten eingetragen.</p>
        ) : (
          <div className="divide-y divide-[#E4DDD0]">
            {availability.map((slot) => (
              <div key={slot.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="text-base font-semibold text-[#1E2421]">
                    {slot.helperFirstName} · {slot.weekday}, {slot.timeRange}
                  </div>
                  {slot.note && (
                    <div className="text-sm text-[#4F5B55] mt-0.5">{slot.note}</div>
                  )}
                </div>
                <div className="text-sm font-mono-nums font-medium text-[#0F5C46] shrink-0">
                  ca. {slot.durationMinutes} Min.
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* PIN Modal */}
      {pinModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E2421]/50 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pin-modal-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#E4DDD0] bg-[#FAF7F2] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="pin-modal-title" className="font-display text-xl font-semibold text-[#1E2421]">
                  Gemeinde-PIN eingeben
                </h3>
                <p className="mt-1 text-sm text-[#4F5B55]">
                  Zum Schutz vor Spam benötigt der Helferplan einmalig den 4-stelligen PIN unserer Moschee (Standard: 1447, im Vorstand änderbar).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4F5B55] hover:bg-[#EDE6DA]"
                aria-label="Schließen"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePinVerify} className="mt-4 space-y-4">
              <div>
                <label htmlFor="community-pin-input" className="block text-sm font-semibold text-[#1E2421]">
                  4-stelliger Gemeinde-PIN
                </label>
                <input
                  id="community-pin-input"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="••••"
                  autoFocus
                  className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#D8CFC0] bg-white px-4 text-center font-mono-nums text-2xl tracking-[0.4em] text-[#1E2421] focus:border-[#0F5C46] focus:outline-none"
                />
              </div>

              {pinError && (
                <p className="text-sm font-medium text-[#991B1B]">{pinError}</p>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#0F5C46] px-4 py-2.5 text-base font-semibold text-white hover:bg-[#0A4232]"
              >
                PIN bestätigen &amp; speichern
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Claim Task Modal */}
      {claimTask && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E2421]/50 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="claim-modal-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#E4DDD0] bg-[#FAF7F2] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="claim-modal-title" className="font-display text-xl font-semibold text-[#1E2421]">
                  Aufgabe übernehmen
                </h3>
                <p className="mt-1 text-sm text-[#4F5B55]">
                  {claimTask.title} · {claimTask.dateLabel} ({claimTask.timeWindow})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClaimTask(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4F5B55] hover:bg-[#EDE6DA]"
                aria-label="Schließen"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleClaimSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="helper-firstname" className="block text-sm font-semibold text-[#1E2421]">
                  Dein Vorname (öffentlich im Plan sichtbar)
                </label>
                <input
                  id="helper-firstname"
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="z. B. Karim"
                  className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-white px-3.5 text-base text-[#1E2421] focus:border-[#0F5C46] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="helper-phone" className="block text-sm font-semibold text-[#1E2421]">
                  Handynummer (nur für den Vorstand sichtbar)
                </label>
                <input
                  id="helper-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="z. B. 0176 12345678"
                  className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-white px-3.5 text-base text-[#1E2421] focus:border-[#0F5C46] focus:outline-none"
                />
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#4F5B55]">
                  <ShieldCheck className="h-4 w-4 text-[#0F5C46] shrink-0" aria-hidden="true" />
                  <span>DSGVO-geschützt: Wird niemals öffentlich angezeigt.</span>
                </p>
              </div>

              {actionError && (
                <p className="text-sm font-medium text-[#991B1B]">{actionError}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] rounded-xl bg-[#0F5C46] px-4 py-2.5 text-base font-semibold text-white hover:bg-[#0A4232] disabled:opacity-60"
              >
                {submitting ? 'Wird eingetragen…' : 'Verbindlich eintragen'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Free Time Availability Modal */}
      {availModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E2421]/50 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="avail-modal-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#E4DDD0] bg-[#FAF7F2] p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="avail-modal-title" className="font-display text-xl font-semibold text-[#1E2421]">
                  Freie Zeit eintragen
                </h3>
                <p className="mt-1 text-sm text-[#4F5B55]">
                  Gib kurz an, wann du 30–60 Min. spontan in der Moschee mithelfen kannst.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAvailModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4F5B55] hover:bg-[#EDE6DA]"
                aria-label="Schließen"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAvailabilitySubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="avail-day" className="block text-sm font-semibold text-[#1E2421]">
                    Wochentag
                  </label>
                  <select
                    id="avail-day"
                    value={availWeekday}
                    onChange={(e) => setAvailWeekday(e.target.value)}
                    className="mt-1 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-white px-3 text-base text-[#1E2421]"
                  >
                    {['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'].map(
                      (d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label htmlFor="avail-duration" className="block text-sm font-semibold text-[#1E2421]">
                    Dauer (Min.)
                  </label>
                  <select
                    id="avail-duration"
                    value={availDuration}
                    onChange={(e) => setAvailDuration(Number(e.target.value))}
                    className="mt-1 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-white px-3 text-base text-[#1E2421]"
                  >
                    <option value={30}>30 Min.</option>
                    <option value={45}>45 Min.</option>
                    <option value={60}>60 Min.</option>
                    <option value={90}>90 Min.</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="avail-time" className="block text-sm font-semibold text-[#1E2421]">
                  Uhrzeit / Zeitraum
                </label>
                <input
                  id="avail-time"
                  type="text"
                  required
                  value={availTimeRange}
                  onChange={(e) => setAvailTimeRange(e.target.value)}
                  placeholder="z. B. nach Asr (16:00 – 17:00 Uhr)"
                  className="mt-1 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-white px-3.5 text-base text-[#1E2421]"
                />
              </div>

              <div>
                <label htmlFor="avail-name" className="block text-sm font-semibold text-[#1E2421]">
                  Vorname
                </label>
                <input
                  id="avail-name"
                  type="text"
                  required
                  value={availName}
                  onChange={(e) => setAvailName(e.target.value)}
                  placeholder="z. B. Hamza"
                  className="mt-1 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-white px-3.5 text-base text-[#1E2421]"
                />
              </div>

              <div>
                <label htmlFor="avail-phone" className="block text-sm font-semibold text-[#1E2421]">
                  Handynummer (nur für Vorstand sichtbar)
                </label>
                <input
                  id="avail-phone"
                  type="tel"
                  required
                  value={availPhone}
                  onChange={(e) => setAvailPhone(e.target.value)}
                  placeholder="z. B. 0176 98765432"
                  className="mt-1 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-white px-3.5 text-base text-[#1E2421]"
                />
              </div>

              <div>
                <label htmlFor="avail-note" className="block text-sm font-semibold text-[#1E2421]">
                  Hinweis (optional)
                </label>
                <input
                  id="avail-note"
                  type="text"
                  value={availNote}
                  onChange={(e) => setAvailNote(e.target.value)}
                  placeholder="z. B. gerne Küche oder Staubsaugen"
                  className="mt-1 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-white px-3.5 text-base text-[#1E2421]"
                />
              </div>

              {actionError && (
                <p className="text-sm font-medium text-[#991B1B]">{actionError}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] rounded-xl bg-[#0F5C46] px-4 py-2.5 text-base font-semibold text-white hover:bg-[#0A4232] disabled:opacity-60"
              >
                {submitting ? 'Wird gespeichert…' : 'Verfügbarkeit eintragen'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
