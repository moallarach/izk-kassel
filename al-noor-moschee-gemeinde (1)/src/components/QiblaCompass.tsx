import React, { useEffect, useState } from 'react';
import { Compass, LocateFixed, Navigation } from 'lucide-react';
import { calculateQiblaBearing, getCardinalDirectionDe } from '../utils/prayerUtils';

interface QiblaCompassProps {
  defaultLat: number;
  defaultLon: number;
  locationLabel: string;
}

interface DeviceOrientationWithWebkit extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

export const QiblaCompass: React.FC<QiblaCompassProps> = ({
  defaultLat,
  defaultLon,
  locationLabel,
}) => {
  const [coords, setCoords] = useState<{ lat: number; lon: number; isGps: boolean }>({
    lat: defaultLat,
    lon: defaultLon,
    isGps: false,
  });
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null);
  const [compassActive, setCompassActive] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!coords.isGps) {
      setCoords({ lat: defaultLat, lon: defaultLon, isGps: false });
    }
  }, [defaultLat, defaultLon, coords.isGps]);

  useEffect(() => {
    if (!compassActive) return;

    const handleOrientation = (event: Event) => {
      const e = event as DeviceOrientationWithWebkit;
      if (typeof e.webkitCompassHeading === 'number') {
        setDeviceHeading(e.webkitCompassHeading);
      } else if (typeof e.alpha === 'number') {
        setDeviceHeading((360 - e.alpha) % 360);
      }
    };

    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);

    return () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientation, true);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [compassActive]);

  const activateSensor = async () => {
    const devOrient = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOrient?.requestPermission === 'function') {
      try {
        const res = await devOrient.requestPermission();
        if (res === 'granted') {
          setCompassActive(true);
        } else {
          setGpsStatus('Kompass-Berechtigung im Browser abgelehnt.');
        }
      } catch {
        setCompassActive(true);
      }
    } else {
      setCompassActive(true);
    }
  };

  const requestGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Standortabfrage wird von diesem Gerät nicht unterstützt.');
      return;
    }
    setGpsStatus('Standort wird ermittelt...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          isGps: true,
        });
        setGpsStatus('GPS-Standort aktiv');
      },
      () => {
        setGpsStatus('Standort nicht freigegeben — Moschee-Standort wird verwendet.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const qiblaBearing = calculateQiblaBearing(coords.lat, coords.lon);
  const cardinal = getCardinalDirectionDe(qiblaBearing);
  const arrowRotation = deviceHeading !== null ? qiblaBearing - deviceHeading : qiblaBearing;
  const isAligned =
    deviceHeading !== null &&
    (Math.abs(((qiblaBearing - deviceHeading + 540) % 360) - 180) <= 8);

  return (
    <section
      aria-labelledby="qibla-heading"
      className="rounded-3xl border border-[#E4DDD0] bg-white p-5 sm:p-7"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="max-w-lg">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#B88933]">
            Gebetsrichtung nach Mekka
          </p>
          <h3 id="qibla-heading" className="font-display mt-1 text-2xl font-semibold text-[#1E2421]">
            Digitaler Qibla-Richtungsanzeiger
          </h3>
          <p className="mt-2 text-base leading-relaxed text-[#4F5B55]">
            Für <strong className="font-semibold text-[#1E2421]">{coords.isGps ? 'deinen aktuellen Standort' : locationLabel}</strong>{' '}
            liegt die Qibla bei{' '}
            <span className="font-mono-nums font-semibold text-[#0F5C46]">
              {qiblaBearing}° ({cardinal})
            </span>{' '}
            von geografisch Nord.
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={activateSensor}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F5C46] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0A4232] whitespace-nowrap shrink-0"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>{compassActive ? 'Live-Kompass aktiv' : 'Live-Kompass starten'}</span>
            </button>
            <button
              type="button"
              onClick={requestGps}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D8CFC0] bg-[#FAF7F2] px-4 py-2.5 text-sm font-semibold text-[#1E2421] transition-colors hover:bg-[#EFE9DF] whitespace-nowrap shrink-0"
            >
              <LocateFixed className="h-4 w-4 text-[#0F5C46]" aria-hidden="true" />
              <span>Meinen GPS-Standort nutzen</span>
            </button>
          </div>

          {gpsStatus && (
            <p className="mt-3 text-sm text-[#4F5B55]">{gpsStatus}</p>
          )}
          {compassActive && deviceHeading === null && (
            <p className="mt-2 text-sm text-[#4F5B55]">
              Hinweis: Auf Desktop-Geräten ohne Magnetsensor zeigt der Pfeil fest auf {qiblaBearing}° ({cardinal}).
            </p>
          )}
        </div>

        {/* Crisp Compass Dial */}
        <div className="flex flex-col items-center justify-center shrink-0">
          <div
            className={`relative flex h-48 w-48 items-center justify-center rounded-full border-2 transition-colors ${
              isAligned
                ? 'border-[#0F5C46] bg-[#E8F3EE]'
                : 'border-[#E4DDD0] bg-[#FAF7F2]'
            }`}
          >
            <svg
              viewBox="0 0 200 200"
              className="h-full w-full"
              role="img"
              aria-label={`Qibla Kompass zeigt ${qiblaBearing} Grad ${cardinal}`}
            >
              <circle
                cx="100"
                cy="100"
                r="88"
                fill="none"
                stroke="#D8CFC0"
                strokeWidth="1.5"
                strokeDasharray="3 5"
              />
              {/* Cardinal ticks */}
              <g
                transform={`rotate(${deviceHeading !== null ? -deviceHeading : 0} 100 100)`}
                style={{ transition: 'transform 150ms ease-out' }}
              >
                <text x="100" y="24" textAnchor="middle" fill="#B88933" fontSize="13" fontWeight="700">
                  N
                </text>
                <text x="178" y="105" textAnchor="middle" fill="#4F5B55" fontSize="12" fontWeight="600">
                  O
                </text>
                <text x="100" y="185" textAnchor="middle" fill="#4F5B55" fontSize="12" fontWeight="600">
                  S
                </text>
                <text x="22" y="105" textAnchor="middle" fill="#4F5B55" fontSize="12" fontWeight="600">
                  W
                </text>
              </g>

              {/* Qibla Pointer */}
              <g
                transform={`rotate(${arrowRotation} 100 100)`}
                style={{ transition: 'transform 150ms ease-out' }}
              >
                <polygon points="100,26 112,102 100,92 88,102" fill="#0F5C46" />
                <polygon points="100,174 108,102 100,110 92,102" fill="#D8CFC0" />
                <circle cx="100" cy="100" r="9" fill="#C99A3E" stroke="#FAF7F2" strokeWidth="2.5" />
                {/* Kaaba small marker at tip */}
                <rect x="94" y="14" width="12" height="10" rx="2" fill="#1E2421" />
                <line x1="94" y1="18" x2="106" y2="18" stroke="#C99A3E" strokeWidth="1.5" />
              </g>
            </svg>
          </div>

          <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-[#1E2421]">
            <Navigation className="h-4 w-4 text-[#0F5C46]" aria-hidden="true" />
            <span className="font-mono-nums">{qiblaBearing}°</span>
            <span aria-hidden="true">·</span>
            <span>{isAligned ? 'Ausgerichtet auf Mekka' : cardinal}</span>
          </div>
        </div>
      </div>
    </section>
  );
};
