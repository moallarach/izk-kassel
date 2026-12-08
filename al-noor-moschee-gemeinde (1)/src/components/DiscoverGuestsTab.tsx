import React, { useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  DoorOpen,
  Droplets,
  Send,
  Users,
} from 'lucide-react';
import { submitTourRequest, toggleEventRsvp } from '../lib/api';
import type { BootstrapPayload, CommunityEvent } from '../types';

interface DiscoverGuestsTabProps {
  events: CommunityEvent[];
  mosqueName: string;
  heroImageUrl?: string;
  onDataUpdate: (payload: BootstrapPayload) => void;
}

const RSVP_STORAGE_KEY = 'alnoor_rsvp_ids_v1';

const WELCOME_GUIDE_ITEMS = [
  {
    title: 'Ablauf eines Gebets & Ankommen',
    body: 'Ziehe im Eingangsbereich einfach deine Schuhe aus und stelle sie ins Regal. Im Gebetsraum herrscht eine ruhige, respektvolle Atmosphäre. Als Gast kannst du hinten sitzen, still zuschauen oder einfach mitmachen — niemand erwartet Vorkenntnisse.',
  },
  {
    title: 'Kleiderordnung',
    body: 'Komm gerne in sauberer, alltagstauglicher Kleidung, die Schultern und Knie bedeckt. Frauen tragen im Gebetsbereich ein lockeres Tuch auf dem Kopf — passende Leih-Tücher liegen im Eingangsbereich kostenlos bereit.',
  },
  {
    title: 'Eingänge & Räume für Männer & Frauen',
    body: 'Beide Eingänge sind deutlich auf Deutsch beschildert. Männer und Frauen haben eigene Wudu-Bereiche (Waschräume) sowie eigene, ruhige Gebetsbereiche. Familien und Besuchergruppen werden am Haupteingang herzlich empfangen.',
  },
  {
    title: 'Tipps für deinen ersten Besuch',
    body: 'Komm idealerweise 10 Minuten vor einer Gebetszeit oder am besten zum Nachmittags- bzw. Freitagsprogramm. Sprich gerne jemanden am Eingang an — nach dem Gebet gibt es oft Tee und Zeit für Fragen.',
  },
];

interface LearningStep {
  title: string;
  arabic?: string;
  meaning?: string;
  instruction: string;
}

const WUDU_STEPS: LearningStep[] = [
  {
    title: '1. Absicht (Niyyah) & Bismillah',
    arabic: 'Bismillahir-Rahmanir-Rahim',
    meaning: 'Im Namen Allahs, des Allerbarmers, des Barmherzigen',
    instruction: 'Fasse innerlich die Absicht, dich für das Gebet zu reinigen, und beginne ruhig mit „Bismillah“.',
  },
  {
    title: '2. Hände waschen (3×)',
    instruction: 'Wasche beide Hände gründlich bis einschließlich zu den Handgelenken und zwischen den Fingern, beginnend mit der rechten Hand.',
  },
  {
    title: '3. Mund & Nase spülen (3×)',
    instruction: 'Spüle dreimal den Mund mit Wasser aus. Ziehe anschließend sanft Wasser in die Nasenlöcher und schnäuze es mit der linken Hand wieder aus.',
  },
  {
    title: '4. Gesicht waschen (3×)',
    instruction: 'Wasche das gesamte Gesicht dreimal — vom Haaransatz an der Stirn bis zum Kinn und von Ohr zu Ohr.',
  },
  {
    title: '5. Unterarme bis zu den Ellbogen (3×)',
    instruction: 'Wasche zuerst den rechten Arm von den Fingerspitzen bis einschließlich über den Ellbogen (3×), danach den linken Arm genauso (3×).',
  },
  {
    title: '6. Über den Kopf & die Ohren streichen (1×)',
    instruction: 'Streiche mit nassen Händen einmal von der Stirn bis zum Nacken und wieder zurück. Reinige anschließend mit den Zeigefingern die Ohrmuscheln.',
  },
  {
    title: '7. Füße bis über die Knöchel waschen (3×)',
    instruction: 'Wasche zuerst den rechten Fuß bis einschließlich über den Knöchel und zwischen den Zehen (3×), danach den linken Fuß (3×). Damit ist das Wudu abgeschlossen.',
  },
];

const SALAH_STEPS: LearningStep[] = [
  {
    title: '1. Aufrecht stehen & Takbir',
    arabic: 'Allahu Akbar',
    meaning: 'Allah ist am größten',
    instruction: 'Stelle dich in Richtung Mekka (Qibla), hebe beide Hände bis zu den Ohrläppchen oder Schultern und beginne das Gebet mit „Allahu Akbar“.',
  },
  {
    title: '2. Rezitation der Al-Fatiha',
    arabic: 'Al-hamdu lillahi Rabbil-alamin…',
    meaning: 'Alles Lob gebührt Allah, dem Herrn der Welten…',
    instruction: 'Lege die rechte Hand über die linke auf der Brust. Rezitiere leise die Eröffnungssure Al-Fatiha und anschließend eine kurze Sure.',
  },
  {
    title: '3. Verbeugung (Ruku)',
    arabic: 'Subhana Rabbiyal-Azim (3×)',
    meaning: 'Gepriesen sei mein gewaltiger Herr',
    instruction: 'Sage „Allahu Akbar“, beuge den Oberkörper waagerecht nach vorn und stütze die Hände auf den Knien ab. Der Rücken bleibt gerade.',
  },
  {
    title: '4. Wieder aufrichten (I’tidal)',
    arabic: 'Sami’Allahu liman hamidah · Rabbana wa lakal-hamd',
    meaning: 'Allah erhört den, der Ihn lobt · Unser Herr, Dir gebührt alles Lob',
    instruction: 'Richte dich ruhig wieder vollständig auf und lasse die Arme kurz locker seitlich hängen.',
  },
  {
    title: '5. Erste Niederwerfung (Sujud)',
    arabic: 'Subhana Rabbiyal-A’la (3×)',
    meaning: 'Gepriesen sei mein allerhöchster Herr',
    instruction: 'Sage „Allahu Akbar“ und gehe in die Niederwerfung: Stirn, Nase, beide Handflächen, Knie und Zehenspitzen berühren den Gebetsteppich.',
  },
  {
    title: '6. Kurzes Sitzen & zweite Niederwerfung',
    arabic: 'Rabbighfir li',
    meaning: 'Mein Herr, vergib mir',
    instruction: 'Setze dich kurz ruhig zwischen die Fersen, bitte um Vergebung und vollziehe danach die zweite Niederwerfung (Sujud) auf dieselbe Weise.',
  },
  {
    title: '7. Sitzung (Tashahhud) & Friedensgruß (Taslim)',
    arabic: 'As-salamu alaikum wa rahmatullah',
    meaning: 'Friede sei mit euch und die Barmherzigkeit Allahs',
    instruction: 'In der abschließenden Sitzung wird das Glaubenszeugnis (Tashahhud) und das Segensgebet gesprochen. Zum Abschluss wendest du den Kopf nach rechts und dann nach links mit dem Friedensgruß.',
  },
];

export const DiscoverGuestsTab: React.FC<DiscoverGuestsTabProps> = ({
  events,
  mosqueName,
  heroImageUrl,
  onDataUpdate,
}) => {
  const [rsvpIds, setRsvpIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RSVP_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [rsvpPendingId, setRsvpPendingId] = useState<string | null>(null);

  // Interactive Learning Helper
  const [learnMode, setLearnMode] = useState<'wudu' | 'salah'>('wudu');
  const [stepIdx, setStepIdx] = useState(0);

  // Tour Request Form
  const [nameOrGroup, setNameOrGroup] = useState('');
  const [contact, setContact] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [groupSize, setGroupSize] = useState(4);
  const [message, setMessage] = useState('');
  const [tourSubmitting, setTourSubmitting] = useState(false);
  const [tourSuccess, setTourSuccess] = useState(false);
  const [tourError, setTourError] = useState<string | null>(null);

  const activeSteps = learnMode === 'wudu' ? WUDU_STEPS : SALAH_STEPS;
  const currentStep = activeSteps[stepIdx] || activeSteps[0];

  const toggleRsvp = async (eventId: string) => {
    const currentlyAttending = rsvpIds.includes(eventId);
    setRsvpPendingId(eventId);
    try {
      const json = await toggleEventRsvp(eventId, !currentlyAttending);
      onDataUpdate(json.payload);
      const nextIds = currentlyAttending
        ? rsvpIds.filter((id) => id !== eventId)
        : [...rsvpIds, eventId];
      setRsvpIds(nextIds);
      try {
        localStorage.setItem(RSVP_STORAGE_KEY, JSON.stringify(nextIds));
      } catch {
        // ignore
      }
    } catch {
      // keep previous state on network error
    } finally {
      setRsvpPendingId(null);
    }
  };

  const handleTourSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTourSubmitting(true);
    setTourError(null);
    setTourSuccess(false);
    try {
      await submitTourRequest({
        nameOrGroup: nameOrGroup.trim(),
        contact: contact.trim(),
        preferredDate: preferredDate.trim(),
        groupSize,
        message: message.trim(),
      });
      setTourSuccess(true);
      setNameOrGroup('');
      setContact('');
      setPreferredDate('');
      setGroupSize(4);
      setMessage('');
    } catch (err) {
      setTourError(
        err instanceof Error ? err.message : 'Anfrage konnte nicht gesendet werden.'
      );
    } finally {
      setTourSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Welcome Hero with Mosque Interior Photography */}
      <section className="relative overflow-hidden rounded-3xl border border-[#E4DDD0] bg-[#0F5C46] text-white">
        <div className="relative h-56 sm:h-72 w-full">
          <img
            src={heroImageUrl || '/src/assets/images/mosque_hero_interior_1796728477512.jpg'}
            alt={`Gebetssaal der ${mosqueName}`}
            referrerPolicy="no-referrer"
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.fallbackApplied) {
                img.dataset.fallbackApplied = '1';
                img.src = '/src/assets/images/mosque_hero_interior_1796728477512.jpg';
              }
            }}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#132921]/95 via-[#132921]/55 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F5D68E]">
              Offenes Haus für Nachbarn, Gäste &amp; Interessierte
            </p>
            <h1 className="font-display mt-1 text-2xl sm:text-4xl font-semibold text-white">
              Neu in der Moschee? Herzlich willkommen!
            </h1>
            <p className="mt-2 max-w-2xl text-sm sm:text-base text-[#E4F2EC]">
              Ob zum ersten Gebet, für eine Schulklasse oder einfach aus Neugier — hier findest du Orientierung, Veranstaltungen und eine klare Schritt-für-Schritt-Hilfe.
            </p>
          </div>
        </div>
      </section>

      {/* "Neu in der Moschee?" Guide */}
      <section aria-labelledby="welcome-guide-heading">
        <div className="flex items-center gap-2 mb-4">
          <DoorOpen className="h-5 w-5 text-[#0F5C46]" aria-hidden="true" />
          <h2 id="welcome-guide-heading" className="font-display text-2xl font-semibold text-[#1E2421]">
            Orientierung für deinen ersten Besuch
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {WELCOME_GUIDE_ITEMS.map((item, idx) => (
            <article key={item.title} className="rounded-2xl border border-[#E4DDD0] bg-white p-5 sm:p-6">
              <div className="text-xs font-mono-nums font-semibold text-[#B88933]">
                0{idx + 1}. Hinweis
              </div>
              <h3 className="mt-1 text-lg font-semibold text-[#1E2421]">{item.title}</h3>
              <p className="mt-2 text-base leading-relaxed text-[#4F5B55]">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Interactive Wudu & Salah Learning Helper */}
      <section
        aria-labelledby="learner-heading"
        className="rounded-3xl border border-[#E4DDD0] bg-white p-5 sm:p-8"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B88933]">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Interaktiver Lernhelfer</span>
            </div>
            <h2 id="learner-heading" className="font-display mt-1 text-2xl font-semibold text-[#1E2421]">
              Wudu &amp; Gebet Schritt für Schritt
            </h2>
          </div>

          <div className="inline-flex rounded-xl bg-[#EDE6DA] p-1 self-start">
            <button
              type="button"
              onClick={() => {
                setLearnMode('wudu');
                setStepIdx(0);
              }}
              className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                learnMode === 'wudu'
                  ? 'bg-[#0F5C46] text-white'
                  : 'text-[#4F5B55] hover:text-[#1E2421]'
              }`}
            >
              <Droplets className="h-4 w-4" aria-hidden="true" />
              <span>Wudu (Waschung)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLearnMode('salah');
                setStepIdx(0);
              }}
              className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                learnMode === 'salah'
                  ? 'bg-[#0F5C46] text-white'
                  : 'text-[#4F5B55] hover:text-[#1E2421]'
              }`}
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Salah (Gebet)</span>
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Step Selector List */}
          <div className="lg:col-span-5 space-y-1.5">
            {activeSteps.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`w-full min-h-[44px] text-left rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors flex items-center justify-between gap-2 ${
                  idx === stepIdx
                    ? 'bg-[#E8F3EE] text-[#0F5C46] font-semibold'
                    : 'text-[#4F5B55] hover:bg-[#FAF7F2] hover:text-[#1E2421]'
                }`}
              >
                <span className="truncate">{s.title}</span>
                {idx < stepIdx && <Check className="h-4 w-4 text-[#0F5C46] shrink-0" aria-hidden="true" />}
              </button>
            ))}
          </div>

          {/* Active Step Detail */}
          <div className="lg:col-span-7 rounded-2xl border border-[#E4DDD0] bg-[#FAF7F2] p-5 sm:p-6">
            <div className="flex items-center justify-between text-xs font-mono-nums text-[#4F5B55]">
              <span>
                Schritt {stepIdx + 1} von {activeSteps.length}
              </span>
              <span>{learnMode === 'wudu' ? 'Gebetswaschung' : 'Gebetsablauf'}</span>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E4DDD0]">
              <div
                className="h-full bg-[#0F5C46] transition-all duration-200"
                style={{ width: `${((stepIdx + 1) / activeSteps.length) * 100}%` }}
              />
            </div>

            <h3 className="font-display mt-5 text-xl sm:text-2xl font-semibold text-[#1E2421]">
              {currentStep.title}
            </h3>

            {currentStep.arabic && (
              <div className="mt-3 rounded-xl border border-[#C99A3E]/35 bg-[#FBF6EB] px-4 py-3">
                <div className="text-base font-semibold text-[#1E2421]">
                  Aussprache: {currentStep.arabic}
                </div>
                {currentStep.meaning && (
                  <div className="mt-0.5 text-sm text-[#4F5B55]">
                    Bedeutung: „{currentStep.meaning}“
                  </div>
                )}
              </div>
            )}

            <p className="mt-4 text-base leading-relaxed text-[#1E2421]">
              {currentStep.instruction}
            </p>

            <div className="mt-6 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                disabled={stepIdx === 0}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[#D8CFC0] bg-white px-4 py-2 text-sm font-semibold text-[#1E2421] hover:bg-[#EFE9DF] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Zurück</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setStepIdx((i) => (i + 1 < activeSteps.length ? i + 1 : 0))
                }
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F5C46] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A4232]"
              >
                <span>{stepIdx + 1 < activeSteps.length ? 'Nächster Schritt' : 'Von vorn starten'}</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Events & Courses with Unverbindlich "Ich komme vorbei" Counter */}
      <section aria-labelledby="events-heading">
        <div className="flex items-center gap-2 mb-4">
          <CalendarDays className="h-5 w-5 text-[#0F5C46]" aria-hidden="true" />
          <h2 id="events-heading" className="font-display text-2xl font-semibold text-[#1E2421]">
            Veranstaltungen &amp; offene Kurse
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((evt) => {
            const attending = rsvpIds.includes(evt.id);
            const busy = rsvpPendingId === evt.id;

            return (
              <article
                key={evt.id}
                className="rounded-2xl border border-[#E4DDD0] bg-white p-5 sm:p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="text-xs text-[#4F5B55]">
                    <span className="font-semibold text-[#B88933]">{evt.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{evt.dateLabel}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-nums">{evt.timeLabel}</span>
                  </div>
                  <h3 className="mt-1.5 text-lg font-semibold text-[#1E2421]">{evt.title}</h3>
                  <p className="mt-1 text-sm font-medium text-[#0F5C46]">Ort: {evt.location}</p>
                  <p className="mt-2 text-base leading-relaxed text-[#4F5B55]">{evt.description}</p>
                </div>

                <div className="pt-3 border-t border-[#E4DDD0]/70 flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1.5 text-sm text-[#4F5B55]">
                    <Users className="h-4 w-4 text-[#0F5C46]" aria-hidden="true" />
                    <span className="font-mono-nums font-semibold text-[#1E2421]">{evt.rsvpCount}</span>
                    <span>Personen vorgemerkt</span>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleRsvp(evt.id)}
                    className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                      attending
                        ? 'bg-[#E8F3EE] border border-[#0F5C46] text-[#0F5C46]'
                        : 'bg-[#0F5C46] text-white hover:bg-[#0A4232]'
                    }`}
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{attending ? 'Vorgemerkt ✓' : 'Ich komme vorbei'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Request Mosque Tour / Contact Form */}
      <section
        aria-labelledby="tour-heading"
        className="rounded-3xl border border-[#E4DDD0] bg-white p-5 sm:p-8"
      >
        <div className="max-w-2xl">
          <h2 id="tour-heading" className="font-display text-2xl font-semibold text-[#1E2421]">
            Moscheeführung &amp; Kontakt anfragen
          </h2>
          <p className="mt-1.5 text-base text-[#4F5B55]">
            Für Schulklassen, Nachbarn, Vereine oder interessierte Einzelpersonen — wir nehmen uns gerne Zeit für eine persönliche Führung auf Deutsch.
          </p>

          {tourSuccess && (
            <div className="mt-4 rounded-2xl border border-[#0F5C46]/30 bg-[#E8F3EE] p-4 text-base font-medium text-[#0A4232]">
              Vielen Dank! Deine Anfrage wurde an das Moschee-Team übermittelt. Wir melden uns zeitnah bei dir.
            </div>
          )}

          {tourError && (
            <div className="mt-4 rounded-2xl border border-[#B91C1C]/30 bg-[#FEF2F2] p-4 text-sm font-medium text-[#991B1B]">
              {tourError}
            </div>
          )}

          <form onSubmit={handleTourSubmit} className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tour-name" className="block text-sm font-semibold text-[#1E2421]">
                Name / Schulklasse / Gruppe
              </label>
              <input
                id="tour-name"
                type="text"
                required
                value={nameOrGroup}
                onChange={(e) => setNameOrGroup(e.target.value)}
                placeholder="z. B. Klasse 8b oder Familie Weber"
                className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3.5 text-base text-[#1E2421] focus:border-[#0F5C46] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="tour-contact" className="block text-sm font-semibold text-[#1E2421]">
                E-Mail oder Telefonnummer
              </label>
              <input
                id="tour-contact"
                type="text"
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="z. B. name@beispiel.de"
                className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3.5 text-base text-[#1E2421] focus:border-[#0F5C46] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="tour-date" className="block text-sm font-semibold text-[#1E2421]">
                Wunschtermin (optional)
              </label>
              <input
                id="tour-date"
                type="text"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                placeholder="z. B. nächster Dienstag Vormittag"
                className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3.5 text-base text-[#1E2421] focus:border-[#0F5C46] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="tour-size" className="block text-sm font-semibold text-[#1E2421]">
                Ungefähre Personenzahl
              </label>
              <input
                id="tour-size"
                type="number"
                min={1}
                max={200}
                value={groupSize}
                onChange={(e) => setGroupSize(Number(e.target.value) || 1)}
                className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-3.5 font-mono-nums text-base text-[#1E2421] focus:border-[#0F5C46] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="tour-message" className="block text-sm font-semibold text-[#1E2421]">
                Nachricht oder besondere Wünsche
              </label>
              <textarea
                id="tour-message"
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Fragen, Barrierefreiheit oder Themenschwerpunkte…"
                className="mt-1.5 w-full rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] p-3.5 text-base text-[#1E2421] focus:border-[#0F5C46] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={tourSubmitting}
                className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-[#0F5C46] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#0A4232] disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{tourSubmitting ? 'Wird gesendet…' : 'Führung unverbindlich anfragen'}</span>
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
};
