import React, { useState } from 'react';
import {
  Archive,
  Car,
  Check,
  Copy,
  Droplets,
  ExternalLink,
  Heart,
  Lightbulb,
  MapPin,
  PackageSearch,
  Sparkles,
  TrainFront,
} from 'lucide-react';
import type { LostFoundItem, MosqueSettings } from '../types';

interface CommunityInfoTabProps {
  lostFound: LostFoundItem[];
  settings: MosqueSettings;
}

const OPERATING_COSTS = [
  {
    icon: Droplets,
    title: 'Wasser & Wudu-Versorgung',
    detail: 'Warmwasser für die täglichen Waschungen (Wudu) und die sanitären Anlagen.',
    share: 'ca. 320 € / Monat',
  },
  {
    icon: Lightbulb,
    title: 'Strom & Heizung',
    detail: 'Angenehme Raumtemperatur im Gebetssaal für Kinder, Familien und Senioren.',
    share: 'ca. 680 € / Monat',
  },
  {
    icon: Sparkles,
    title: 'Reinigungsmittel & Instandhaltung',
    detail: 'Teppichpflege, Papierhandtücher, Seife und laufende Reparaturen im Haus.',
    share: 'ca. 240 € / Monat',
  },
];

function safeExternalLink(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export const CommunityInfoTab: React.FC<CommunityInfoTabProps> = ({
  lostFound,
  settings,
}) => {
  const [copiedIban, setCopiedIban] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const handleCopyIban = async () => {
    try {
      await navigator.clipboard.writeText(settings.iban);
      setCopiedIban(true);
      window.setTimeout(() => setCopiedIban(false), 2500);
    } catch {
      // Fallback selection
      setCopiedIban(false);
    }
  };

  const paypalHref = safeExternalLink(settings.paypalUrl);
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    settings.address
  )}`;

  return (
    <div className="space-y-8">
      {/* Digitales Fundbüro */}
      <section aria-labelledby="lost-found-heading">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 mb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B88933]">
              <Archive className="h-4 w-4" aria-hidden="true" />
              <span>Digitales Fundbüro</span>
            </div>
            <h1 id="lost-found-heading" className="font-display mt-1 text-2xl sm:text-3xl font-semibold text-[#1E2421]">
              Liegengelassene Gegenstände
            </h1>
          </div>
          <p className="text-sm text-[#4F5B55]">
            Abzuholen beim Hausmeister oder nach den Gebeten im Büro.
          </p>
        </div>

        {lostFound.length === 0 ? (
          <div className="rounded-3xl border border-[#E4DDD0] bg-white p-8 text-center text-base text-[#4F5B55]">
            Aktuell liegen keine offenen Fundsachen vor.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {lostFound.map((item) => {
              const hasFailed = failedImages[item.id];
              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-[#E4DDD0] bg-white flex flex-col"
                >
                  <div className="aspect-[4/3] w-full bg-[#EFE9DF] relative overflow-hidden">
                    {!hasFailed && item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#E8F3EE] to-[#F5F0E8] p-4 text-center">
                        <PackageSearch className="h-8 w-8 text-[#0F5C46]" aria-hidden="true" />
                        <span className="mt-2 text-sm font-medium text-[#1E2421]">{item.title}</span>
                      </div>
                    )}
                  </div>

                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-xs text-[#4F5B55]">
                        <span className="font-semibold text-[#B88933]">{item.category}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono-nums">Gefunden am {item.foundDate}</span>
                      </div>
                      <h2 className="mt-1 text-lg font-semibold text-[#1E2421]">{item.title}</h2>
                      <p className="mt-1 text-sm text-[#4F5B55]">
                        Fundort: <span className="text-[#1E2421]">{item.foundLocation}</span>
                      </p>
                    </div>
                    {item.note && (
                      <p className="mt-3 pt-3 border-t border-[#E4DDD0]/70 text-sm text-[#0F5C46] font-medium">
                        {item.note}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Freiwillige Unterstützung (Sadaqah) */}
      <section
        aria-labelledby="sadaqah-heading"
        className="rounded-3xl border border-[#E4DDD0] bg-white p-5 sm:p-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-7">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B88933]">
              <Heart className="h-4 w-4" aria-hidden="true" />
              <span>Freiwillige Unterstützung · Sadaqah</span>
            </div>
            <h2 id="sadaqah-heading" className="font-display mt-1 text-2xl sm:text-3xl font-semibold text-[#1E2421]">
              Transparente Betriebskosten unserer Moschee
            </h2>
            <p className="mt-2 text-base leading-relaxed text-[#4F5B55]">
              Unsere Gemeinde finanziert sich zu 100 % durch freiwillige Spenden. Jeder Beitrag hilft direkt, die Türen für Gebet, Bildung und Nachbarschaft offen zu halten.
            </p>

            <div className="mt-5 divide-y divide-[#E4DDD0] border-t border-b border-[#E4DDD0]">
              {OPERATING_COSTS.map((cost) => {
                const Icon = cost.icon;
                return (
                  <div key={cost.title} className="py-3.5 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <Icon className="h-5 w-5 text-[#0F5C46] mt-0.5 shrink-0" aria-hidden="true" />
                      <div>
                        <div className="text-base font-semibold text-[#1E2421]">{cost.title}</div>
                        <div className="text-sm text-[#4F5B55]">{cost.detail}</div>
                      </div>
                    </div>
                    <div className="font-mono-nums text-sm font-semibold text-[#0F5C46] whitespace-nowrap shrink-0">
                      {cost.share}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* IBAN Copy & PayPal Box */}
          <div className="lg:col-span-5 rounded-2xl border border-[#C99A3E]/35 bg-[#FAF7F2] p-5 sm:p-6">
            <h3 className="font-display text-xl font-semibold text-[#1E2421]">
              Spendenkonto des Vereins
            </h3>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div>
                <dt className="text-[#4F5B55]">Kontoinhaber</dt>
                <dd className="font-semibold text-[#1E2421]">{settings.accountHolder}</dd>
              </div>
              <div>
                <dt className="text-[#4F5B55]">Bank</dt>
                <dd className="font-medium text-[#1E2421]">{settings.bankName}</dd>
              </div>
              <div>
                <dt className="text-[#4F5B55]">IBAN</dt>
                <dd className="mt-1 rounded-xl border border-[#D8CFC0] bg-white px-3.5 py-2.5 font-mono-nums text-base font-semibold tracking-wide text-[#1E2421] break-all">
                  {settings.iban}
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-col gap-3">
              <button
                type="button"
                onClick={handleCopyIban}
                className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F5C46] px-4 py-2.5 text-base font-semibold text-white transition-colors hover:bg-[#0A4232]"
              >
                {copiedIban ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>IBAN kopiert ✓</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>IBAN kopieren</span>
                  </>
                )}
              </button>

              {paypalHref && (
                <a
                  href={paypalHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#D8CFC0] bg-white px-4 py-2.5 text-base font-semibold text-[#1E2421] transition-colors hover:bg-[#EFE9DF]"
                >
                  <span>Per PayPal unterstützen</span>
                  <ExternalLink className="h-4 w-4 text-[#0F5C46]" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Anfahrt & Parkmöglichkeiten */}
      <section
        aria-labelledby="directions-heading"
        className="overflow-hidden rounded-3xl border border-[#E4DDD0] bg-white"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 min-h-[220px] bg-[#EFE9DF]">
            <img
              src={settings.exteriorImageUrl || '/src/assets/images/mosque_exterior_welcome_1796728476424.jpg'}
              alt={`Außenansicht ${settings.mosqueName}`}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallbackApplied) {
                  img.dataset.fallbackApplied = '1';
                  img.src = '/src/assets/images/mosque_exterior_welcome_1796728476424.jpg';
                }
              }}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="lg:col-span-7 p-5 sm:p-8 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B88933]">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>Anfahrt &amp; Parken</span>
              </div>
              <h2 id="directions-heading" className="font-display mt-1 text-2xl font-semibold text-[#1E2421]">
                So findest du zu uns
              </h2>
              <p className="mt-2 text-base font-semibold text-[#0F5C46]">{settings.address}</p>

              <div className="mt-4 space-y-3 text-base text-[#4F5B55]">
                <div className="flex items-start gap-3">
                  <TrainFront className="h-5 w-5 text-[#0F5C46] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-semibold text-[#1E2421]">ÖPNV &amp; Bahn:</strong>{' '}
                    {settings.transitInfo}
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Car className="h-5 w-5 text-[#0F5C46] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <strong className="font-semibold text-[#1E2421]">Parkmöglichkeiten:</strong>{' '}
                    {settings.parkingInfo}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#0F5C46] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A4232]"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>Route in Google Maps öffnen</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
