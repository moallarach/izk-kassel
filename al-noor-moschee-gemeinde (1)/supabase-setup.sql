-- ============================================================================
-- IZK Kassel · Al-Huda-Moschee PWA — Supabase Setup Script
-- Dieses Skript einmalig im Supabase Dashboard unter "SQL Editor" ausführen.
-- Es ist idempotent (kann bei Bedarf erneut ausgeführt werden, ohne Daten zu löschen).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Privates Schema für Passwörter, Geheimschlüssel und Upload-Tickets
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. Tabellen (alle durch Row Level Security geschützt)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS private.mosque_secrets (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  admin_passcode_hash text NULL,
  admin_token_version int NOT NULL DEFAULT 1,
  community_pin text NOT NULL DEFAULT '1447',
  token_secret text NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex')
);

CREATE TABLE IF NOT EXISTS private.upload_tickets (
  object_path text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS public.mosque_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  settings jsonb NOT NULL,
  banner jsonb NOT NULL,
  iqama_rules jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS public.helper_tasks (
  id text PRIMARY KEY,
  title text NOT NULL,
  category text NOT NULL,
  date_label text NOT NULL,
  time_window text NOT NULL,
  duration_minutes int NOT NULL DEFAULT 25,
  status text NOT NULL DEFAULT 'open',
  helper_first_name text NULL,
  helper_phone text NULL,
  claimed_at timestamptz NULL,
  completed_at timestamptz NULL,
  sort_order timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.helper_availability (
  id text PRIMARY KEY,
  weekday text NOT NULL,
  time_range text NOT NULL,
  duration_minutes int NOT NULL DEFAULT 45,
  helper_first_name text NOT NULL,
  helper_phone text NOT NULL,
  note text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.community_events (
  id text PRIMARY KEY,
  title text NOT NULL,
  date_label text NOT NULL,
  time_label text NOT NULL,
  category text NOT NULL,
  location text NOT NULL,
  description text NOT NULL DEFAULT '',
  rsvp_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lost_found_items (
  id text PRIMARY KEY,
  title text NOT NULL,
  category text NOT NULL,
  found_location text NOT NULL,
  found_date text NOT NULL,
  image_url text NOT NULL,
  note text NULL,
  claimed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tour_requests (
  id text PRIMARY KEY,
  name_or_group text NOT NULL,
  contact text NOT NULL,
  preferred_date text NOT NULL,
  group_size int NOT NULL DEFAULT 1,
  message text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'neu',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- RLS aktivieren, aber KEINE direkten anon-Policies zulassen (alle Zugriffe laufen über sichere RPCs)
ALTER TABLE public.mosque_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.helper_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.helper_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_found_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tour_requests ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 2. Initialdaten für IZK Kassel · Al-Huda-Moschee (nur wenn leer)
-- ----------------------------------------------------------------------------

INSERT INTO private.mosque_secrets (id, community_pin)
VALUES (1, '1447')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.mosque_config (id, settings, banner, iqama_rules)
VALUES (
  1,
  jsonb_build_object(
    'mosqueName', 'IZK Kassel · Al-Huda-Moschee',
    'cityQuery', '34125 Kassel, Germany',
    'address', 'Josephstraße 5, 34125 Kassel',
    'transitInfo', 'KVG Tram & Bus bis Haltestelle Am Stern oder Wesertor (wenige Gehminuten in den Stadtteil Wesertor).',
    'parkingInfo', 'Öffentliche Parkmöglichkeiten entlang der Josephstraße und in den umliegenden Seitenstraßen im Stadtteil Wesertor.',
    'latitude', 51.3204,
    'longitude', 9.5015,
    'coordinatorWhatsapp', '495614919264',
    'iban', 'DE43 5205 0353 0001 1297 99',
    'accountHolder', 'Islamisches Zentrum Kassel e. V.',
    'bankName', 'Kasseler Sparkasse',
    'paypalUrl', 'https://www.izkassel.de',
    'jumuahTime', '13:00',
    'logoUrl', '/icon.svg',
    'heroInteriorImageUrl', '/src/assets/images/mosque_hero_interior_1796728477512.jpg',
    'exteriorImageUrl', '/src/assets/images/mosque_exterior_welcome_1796728476424.jpg'
  ),
  jsonb_build_object(
    'active', true,
    'category', 'jumuah',
    'title', 'Jumu’ah-Freitagsgebet im IZK Kassel (Al-Huda-Moschee)',
    'message', 'Die Khutbah beginnt in der Winterzeit um 13:00 Uhr in der Josephstraße 5. Bitte rechtzeitig eintreffen und Rücksicht auf die Nachbarschaft nehmen.',
    'updatedAt', now()
  ),
  jsonb_build_object(
    'Fajr', jsonb_build_object('mode', 'offset', 'offsetMinutes', 25, 'fixedTime', '06:30'),
    'Dhuhr', jsonb_build_object('mode', 'offset', 'offsetMinutes', 15, 'fixedTime', '13:00'),
    'Asr', jsonb_build_object('mode', 'offset', 'offsetMinutes', 15, 'fixedTime', '15:15'),
    'Maghrib', jsonb_build_object('mode', 'offset', 'offsetMinutes', 7, 'fixedTime', '17:00'),
    'Isha', jsonb_build_object('mode', 'offset', 'offsetMinutes', 15, 'fixedTime', '19:00')
  )
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.helper_tasks (id, title, category, date_label, time_window, duration_minutes, status, helper_first_name, helper_phone, sort_order)
SELECT v.id, v.title, v.category, v.date_label, v.time_window, v.duration_minutes, v.status, v.helper_first_name, v.helper_phone, v.sort_order
FROM (
  VALUES
    ('task-1', 'Gebetsteppich im Hauptsaal saugen', 'Gebetsraum', 'Donnerstag, 10.12.', '18:30 – 19:00 Uhr', 25, 'open', NULL, NULL, now() - interval '5 minutes'),
    ('task-2', 'Wudu-Bereich & Waschräume reinigen', 'Wudu & Sanitär', 'Freitag, 11.12.', '10:30 – 11:15 Uhr', 35, 'claimed', 'Bilal', '+49 176 5550192', now() - interval '4 minutes'),
    ('task-3', 'Schuhregale ordnen & Eingang fegen', 'Eingang & Schuhe', 'Freitag, 11.12.', '14:30 – 14:50 Uhr', 20, 'open', NULL, NULL, now() - interval '3 minutes'),
    ('task-4', 'Teeküche aufräumen & Müll rausstellen', 'Küche & Hof', 'Samstag, 12.12.', '17:00 – 17:25 Uhr', 25, 'done', 'Amina', '+49 151 5550148', now() - interval '2 minutes'),
    ('task-5', 'Frauen-Gebetsbereich lüften & ordnen', 'Gebetsraum', 'Sonntag, 13.12.', '11:00 – 11:25 Uhr', 25, 'open', NULL, NULL, now() - interval '1 minute')
) AS v(id, title, category, date_label, time_window, duration_minutes, status, helper_first_name, helper_phone, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.helper_tasks);

INSERT INTO public.helper_availability (id, weekday, time_range, duration_minutes, helper_first_name, helper_phone, note)
SELECT 'avail-1', 'Samstag', '14:00 – 15:00 Uhr', 45, 'Yusuf', '+49 172 5550113', 'Kann bei Bedarf Einkäufe oder Hofpflege übernehmen'
WHERE NOT EXISTS (SELECT 1 FROM public.helper_availability);

INSERT INTO public.community_events (id, title, date_label, time_label, category, location, description, rsvp_count)
SELECT v.id, v.title, v.date_label, v.time_label, v.category, v.location, v.description, v.rsvp_count
FROM (
  VALUES
    ('evt-1', 'Tag der offenen Moschee & Nachbarschaftscafé', 'Sonntag, 13.12.', '14:00 – 17:00 Uhr', 'Offen für alle', 'Gemeindesaal & Gebetsraum', 'Führung durch die Moschee, offene Fragerunde, Tee und frisches Gebäck für Nachbarn, Familien und Interessierte.', 18),
    ('evt-2', 'Gemeinsames Sonntags-Frühstück nach Fajr', 'Sonntag, 20.12.', '07:30 – 09:30 Uhr', 'Gemeinschaft', 'Teeküche & Speiseraum', 'Herzliches Beisammensein für Jung und Alt mit warmem Tee, Oliven, Brot und kurzem Impuls-Vortrag.', 24),
    ('evt-3', 'Jugendabend: Leben in Verantwortung', 'Freitag, 18.12.', '19:30 – 21:00 Uhr', 'Jugend (14–25 J.)', 'Jugendraum OG', 'Austausch auf Augenhöhe auf Deutsch, Pizza-Runde und gemeinsames Isha-Gebet.', 12),
    ('evt-4', 'Koran-Lese- & Tajwid-Kurs für Einsteiger', 'Jeden Mittwoch', '18:15 – 19:15 Uhr', 'Bildung', 'Unterrichtsraum 1', 'Schritt-für-Schritt Leseförderung in ruhiger Kleingruppe — auch ohne Vorkenntnisse.', 9)
) AS v(id, title, date_label, time_label, category, location, description, rsvp_count)
WHERE NOT EXISTS (SELECT 1 FROM public.community_events);

INSERT INTO public.lost_found_items (id, title, category, found_location, found_date, image_url, note, claimed)
SELECT v.id, v.title, v.category, v.found_location, v.found_date, v.image_url, v.note, v.claimed
FROM (
  VALUES
    ('lf-1', 'Silberne Armbanduhr & braunes Schlüsseletui', 'Wertsachen', 'Männer-Wudu-Bereich, Ablage rechts', '06.12.2026', '/src/assets/images/lost_found_watch_1796728476152.jpg', 'Abzuholen beim Hausmeister nach Dhuhr oder Jumu’ah.', false),
    ('lf-2', 'Salbeigrünes Leinentuch & Lesebrille im Filzetui', 'Kleidung & Brillen', 'Frauen-Gebetsbereich, hintere Reihe', '04.12.2026', '/src/assets/images/lost_found_scarf_1796728476267.jpg', 'Liegt sicher im Büro-Schrank des Vorstands.', false),
    ('lf-3', 'Grüne Trinkflasche & kleines Notizbuch', 'Alltag', 'Schuhregal Eingangsbereich', '01.12.2026', '/src/assets/images/lost_found_bottle_1796728477206.jpg', 'Nach dem Jugendabend gefunden.', false)
) AS v(id, title, category, found_location, found_date, image_url, note, claimed)
WHERE NOT EXISTS (SELECT 1 FROM public.lost_found_items);

-- ----------------------------------------------------------------------------
-- 3. Storage Bucket & Upload-Policies für Logo & Fotos (1 GB im Free-Tier)
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'mosque-media',
  'mosque-media',
  true,
  3145728,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 3145728,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];

CREATE OR REPLACE FUNCTION public.mosque_check_upload_ticket(p_path text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM private.upload_tickets t
    WHERE t.object_path = p_path
      AND t.expires_at > now()
  );
$$;

DROP POLICY IF EXISTS "Public read mosque media" ON storage.objects;
CREATE POLICY "Public read mosque media"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'mosque-media');

DROP POLICY IF EXISTS "Admin ticket upload mosque media" ON storage.objects;
CREATE POLICY "Admin ticket upload mosque media"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (
  bucket_id = 'mosque-media'
  AND public.mosque_check_upload_ticket(name)
);

-- ----------------------------------------------------------------------------
-- 4. Interne Sicherheits-Hilfsfunktionen (nur im privaten Schema)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.is_safe_media_url(p_url text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_url IS NOT NULL
    AND length(btrim(p_url)) > 0
    AND (
      (left(btrim(p_url), 1) = '/' AND left(btrim(p_url), 2) <> '//')
      OR btrim(p_url) ~* '^https?://'
    );
$$;

CREATE OR REPLACE FUNCTION private.sign_admin_token(p_version int)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_secret text;
  v_exp bigint;
  v_payload_hex text;
  v_sig_hex text;
BEGIN
  SELECT token_secret INTO v_secret FROM private.mosque_secrets WHERE id = 1;
  v_exp := floor(extract(epoch FROM (now() + interval '12 hours')) * 1000)::bigint;
  v_payload_hex := encode(
    convert_to(jsonb_build_object('role', 'admin', 'v', p_version, 'exp', v_exp)::text, 'UTF8'),
    'hex'
  );
  v_sig_hex := encode(
    hmac(convert_to(v_payload_hex, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'),
    'hex'
  );
  RETURN v_payload_hex || '.' || v_sig_hex;
END;
$$;

CREATE OR REPLACE FUNCTION private.assert_admin_token(p_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_parts text[];
  v_payload_hex text;
  v_sig_hex text;
  v_expected_sig text;
  v_secret text;
  v_current_ver int;
  v_claims jsonb;
  v_now_ms bigint;
BEGIN
  IF p_token IS NULL OR length(btrim(p_token)) < 10 THEN
    RAISE EXCEPTION 'Nicht autorisiert. Bitte als Vorstand anmelden.';
  END IF;

  v_parts := string_to_array(btrim(p_token), '.');
  IF array_length(v_parts, 1) <> 2 THEN
    RAISE EXCEPTION 'Nicht autorisiert. Bitte als Vorstand anmelden.';
  END IF;

  v_payload_hex := v_parts[1];
  v_sig_hex := v_parts[2];

  SELECT token_secret, admin_token_version
  INTO v_secret, v_current_ver
  FROM private.mosque_secrets
  WHERE id = 1;

  v_expected_sig := encode(
    hmac(convert_to(v_payload_hex, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'),
    'hex'
  );

  IF digest(v_sig_hex, 'sha256') <> digest(v_expected_sig, 'sha256') THEN
    RAISE EXCEPTION 'Nicht autorisiert. Bitte als Vorstand anmelden.';
  END IF;

  BEGIN
    v_claims := convert_from(decode(v_payload_hex, 'hex'), 'UTF8')::jsonb;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Nicht autorisiert. Bitte als Vorstand anmelden.';
  END;

  v_now_ms := floor(extract(epoch FROM now()) * 1000)::bigint;

  IF coalesce(v_claims->>'role', '') <> 'admin'
     OR coalesce((v_claims->>'v')::int, -1) <> v_current_ver
     OR coalesce((v_claims->>'exp')::bigint, 0) <= v_now_ms THEN
    RAISE EXCEPTION 'Sitzung abgelaufen. Bitte erneut als Vorstand anmelden.';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION private.verify_community_pin(p_pin text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_clean text;
  v_pin text;
BEGIN
  v_clean := left(btrim(coalesce(p_pin, '')), 12);
  IF v_clean !~ '^\d{4}$' THEN
    RETURN false;
  END IF;
  SELECT community_pin INTO v_pin FROM private.mosque_secrets WHERE id = 1;
  RETURN digest(v_clean, 'sha256') = digest(v_pin, 'sha256');
END;
$$;

CREATE OR REPLACE FUNCTION private.build_admin_overview()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_cfg public.mosque_config%ROWTYPE;
  v_pin text;
  v_tasks jsonb;
  v_avail jsonb;
  v_events jsonb;
  v_lf jsonb;
  v_tours jsonb;
BEGIN
  SELECT * INTO v_cfg FROM public.mosque_config WHERE id = 1;
  SELECT community_pin INTO v_pin FROM private.mosque_secrets WHERE id = 1;

  SELECT coalesce(jsonb_agg(
    jsonb_strip_nulls(jsonb_build_object(
      'id', t.id,
      'title', t.title,
      'category', t.category,
      'dateLabel', t.date_label,
      'timeWindow', t.time_window,
      'durationMinutes', t.duration_minutes,
      'status', t.status,
      'helperFirstName', t.helper_first_name,
      'helperPhone', t.helper_phone,
      'claimedAt', t.claimed_at,
      'completedAt', t.completed_at
    )) ORDER BY t.sort_order DESC
  ), '[]'::jsonb)
  INTO v_tasks FROM public.helper_tasks t;

  SELECT coalesce(jsonb_agg(
    jsonb_strip_nulls(jsonb_build_object(
      'id', a.id,
      'weekday', a.weekday,
      'timeRange', a.time_range,
      'durationMinutes', a.duration_minutes,
      'helperFirstName', a.helper_first_name,
      'helperPhone', a.helper_phone,
      'note', a.note,
      'createdAt', a.created_at
    )) ORDER BY a.created_at DESC
  ), '[]'::jsonb)
  INTO v_avail FROM public.helper_availability a;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', e.id,
      'title', e.title,
      'dateLabel', e.date_label,
      'timeLabel', e.time_label,
      'category', e.category,
      'location', e.location,
      'description', e.description,
      'rsvpCount', e.rsvp_count
    ) ORDER BY e.created_at DESC
  ), '[]'::jsonb)
  INTO v_events FROM public.community_events e;

  SELECT coalesce(jsonb_agg(
    jsonb_strip_nulls(jsonb_build_object(
      'id', l.id,
      'title', l.title,
      'category', l.category,
      'foundLocation', l.found_location,
      'foundDate', l.found_date,
      'imageUrl', l.image_url,
      'note', l.note,
      'claimed', l.claimed
    )) ORDER BY l.created_at DESC
  ), '[]'::jsonb)
  INTO v_lf FROM public.lost_found_items l;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', tr.id,
      'nameOrGroup', tr.name_or_group,
      'contact', tr.contact,
      'preferredDate', tr.preferred_date,
      'groupSize', tr.group_size,
      'message', tr.message,
      'createdAt', tr.created_at,
      'status', tr.status
    ) ORDER BY tr.created_at DESC
  ), '[]'::jsonb)
  INTO v_tours FROM public.tour_requests tr;

  RETURN jsonb_build_object(
    'settings', v_cfg.settings,
    'banner', v_cfg.banner,
    'iqamaRules', v_cfg.iqama_rules,
    'tasks', v_tasks,
    'availability', v_avail,
    'events', v_events,
    'lostFound', v_lf,
    'tourRequests', v_tours,
    'communityPin', v_pin
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Öffentliche RPC-Funktionen (DSGVO-sicher: ohne Telefonnummern/PIN/Anfragen)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mosque_public_bootstrap()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_cfg public.mosque_config%ROWTYPE;
  v_tasks jsonb;
  v_avail jsonb;
  v_events jsonb;
  v_lf jsonb;
BEGIN
  SELECT * INTO v_cfg FROM public.mosque_config WHERE id = 1;

  SELECT coalesce(jsonb_agg(
    jsonb_strip_nulls(jsonb_build_object(
      'id', t.id,
      'title', t.title,
      'category', t.category,
      'dateLabel', t.date_label,
      'timeWindow', t.time_window,
      'durationMinutes', t.duration_minutes,
      'status', t.status,
      'helperFirstName', t.helper_first_name,
      'completedAt', t.completed_at
    )) ORDER BY t.sort_order DESC
  ), '[]'::jsonb)
  INTO v_tasks FROM public.helper_tasks t;

  SELECT coalesce(jsonb_agg(
    jsonb_strip_nulls(jsonb_build_object(
      'id', a.id,
      'weekday', a.weekday,
      'timeRange', a.time_range,
      'durationMinutes', a.duration_minutes,
      'helperFirstName', a.helper_first_name,
      'note', a.note,
      'createdAt', a.created_at
    )) ORDER BY a.created_at DESC
  ), '[]'::jsonb)
  INTO v_avail FROM public.helper_availability a;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', e.id,
      'title', e.title,
      'dateLabel', e.date_label,
      'timeLabel', e.time_label,
      'category', e.category,
      'location', e.location,
      'description', e.description,
      'rsvpCount', e.rsvp_count
    ) ORDER BY e.created_at DESC
  ), '[]'::jsonb)
  INTO v_events FROM public.community_events e;

  SELECT coalesce(jsonb_agg(
    jsonb_strip_nulls(jsonb_build_object(
      'id', l.id,
      'title', l.title,
      'category', l.category,
      'foundLocation', l.found_location,
      'foundDate', l.found_date,
      'imageUrl', l.image_url,
      'note', l.note,
      'claimed', l.claimed
    )) ORDER BY l.created_at DESC
  ), '[]'::jsonb)
  INTO v_lf FROM public.lost_found_items l WHERE l.claimed = false;

  RETURN jsonb_build_object(
    'settings', v_cfg.settings,
    'banner', v_cfg.banner,
    'iqamaRules', v_cfg.iqama_rules,
    'tasks', v_tasks,
    'availability', v_avail,
    'events', v_events,
    'lostFound', v_lf
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_verify_pin(p_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  IF NOT private.verify_community_pin(p_pin) THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Der 4-stellige Gemeinde-PIN stimmt leider nicht.');
  END IF;
  RETURN jsonb_build_object('valid', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_claim_task(
  p_pin text,
  p_task_id text,
  p_first_name text,
  p_phone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_first text := left(btrim(coalesce(p_first_name, '')), 40);
  v_phone text := left(btrim(coalesce(p_phone, '')), 32);
  v_status text;
BEGIN
  IF NOT private.verify_community_pin(p_pin) THEN
    RAISE EXCEPTION 'Ungültiger Gemeinde-PIN.';
  END IF;
  IF length(v_first) < 2 OR length(v_phone) < 6 THEN
    RAISE EXCEPTION 'Bitte Vorname und eine gültige Handynummer angeben.';
  END IF;

  SELECT status INTO v_status FROM public.helper_tasks WHERE id = p_task_id;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Aufgabe wurde nicht gefunden.';
  END IF;
  IF v_status <> 'open' THEN
    RAISE EXCEPTION 'Diese Aufgabe wurde bereits übernommen oder erledigt.';
  END IF;

  UPDATE public.helper_tasks
  SET status = 'claimed',
      helper_first_name = v_first,
      helper_phone = v_phone,
      claimed_at = now()
  WHERE id = p_task_id AND status = 'open';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Diese Aufgabe wurde gerade schon übernommen.';
  END IF;

  RETURN jsonb_build_object('payload', public.mosque_public_bootstrap());
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_complete_task(
  p_pin text,
  p_task_id text,
  p_first_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_first text := left(btrim(coalesce(p_first_name, '')), 40);
BEGIN
  IF NOT private.verify_community_pin(p_pin) THEN
    RAISE EXCEPTION 'Ungültiger Gemeinde-PIN.';
  END IF;

  UPDATE public.helper_tasks
  SET status = 'done',
      completed_at = now(),
      helper_first_name = CASE
        WHEN (helper_first_name IS NULL OR helper_first_name = '') AND length(v_first) > 0 THEN v_first
        ELSE helper_first_name
      END
  WHERE id = p_task_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Aufgabe wurde nicht gefunden.';
  END IF;

  RETURN jsonb_build_object('payload', public.mosque_public_bootstrap());
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_add_availability(
  p_pin text,
  p_weekday text,
  p_time_range text,
  p_duration_minutes int,
  p_first_name text,
  p_phone text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_weekday text := left(btrim(coalesce(p_weekday, '')), 24);
  v_range text := left(btrim(coalesce(p_time_range, '')), 40);
  v_first text := left(btrim(coalesce(p_first_name, '')), 40);
  v_phone text := left(btrim(coalesce(p_phone, '')), 32);
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 140), '');
  v_dur int := least(240, greatest(15, coalesce(p_duration_minutes, 45)));
BEGIN
  IF NOT private.verify_community_pin(p_pin) THEN
    RAISE EXCEPTION 'Ungültiger Gemeinde-PIN.';
  END IF;
  IF length(v_weekday) = 0 OR length(v_range) = 0 OR length(v_first) < 2 OR length(v_phone) < 6 THEN
    RAISE EXCEPTION 'Bitte alle Pflichtfelder ausfüllen.';
  END IF;

  INSERT INTO public.helper_availability (id, weekday, time_range, duration_minutes, helper_first_name, helper_phone, note)
  VALUES ('avail-' || left(gen_random_uuid()::text, 8), v_weekday, v_range, v_dur, v_first, v_phone, v_note);

  DELETE FROM public.helper_availability
  WHERE id NOT IN (
    SELECT id FROM public.helper_availability ORDER BY created_at DESC LIMIT 40
  );

  RETURN jsonb_build_object('payload', public.mosque_public_bootstrap());
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_toggle_event_rsvp(
  p_event_id text,
  p_attending boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_delta int := CASE WHEN p_attending IS false THEN -1 ELSE 1 END;
BEGIN
  UPDATE public.community_events
  SET rsvp_count = greatest(0, rsvp_count + v_delta)
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Veranstaltung nicht gefunden.';
  END IF;

  RETURN jsonb_build_object('payload', public.mosque_public_bootstrap());
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_submit_tour_request(
  p_name_or_group text,
  p_contact text,
  p_preferred_date text,
  p_group_size int,
  p_message text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_name text := left(btrim(coalesce(p_name_or_group, '')), 80);
  v_contact text := left(btrim(coalesce(p_contact, '')), 80);
  v_date text := coalesce(nullif(left(btrim(coalesce(p_preferred_date, '')), 40), ''), 'Nach Absprache');
  v_size int := least(200, greatest(1, coalesce(p_group_size, 1)));
  v_msg text := left(btrim(coalesce(p_message, '')), 500);
BEGIN
  IF length(v_name) < 2 OR length(v_contact) < 4 THEN
    RAISE EXCEPTION 'Bitte Name/Gruppe und eine Kontaktmöglichkeit angeben.';
  END IF;

  INSERT INTO public.tour_requests (id, name_or_group, contact, preferred_date, group_size, message, status)
  VALUES ('tour-' || left(gen_random_uuid()::text, 8), v_name, v_contact, v_date, v_size, v_msg, 'neu');

  DELETE FROM public.tour_requests
  WHERE id NOT IN (
    SELECT id FROM public.tour_requests ORDER BY created_at DESC LIMIT 100
  );

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Vorstands-/Admin-RPCs (Passwort-Hash, Token-Prüfung & CRUD)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mosque_admin_status()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_hash text;
BEGIN
  SELECT admin_passcode_hash INTO v_hash FROM private.mosque_secrets WHERE id = 1;
  RETURN jsonb_build_object(
    'needsBootstrap', (v_hash IS NULL),
    'usesEnvPasscode', false
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_claim(p_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_hash text;
  v_ver int;
  v_pw text := left(btrim(coalesce(p_password, '')), 128);
BEGIN
  SELECT admin_passcode_hash, admin_token_version
  INTO v_hash, v_ver
  FROM private.mosque_secrets WHERE id = 1;

  IF v_hash IS NOT NULL THEN
    RAISE EXCEPTION 'Admin-Passwort wurde bereits eingerichtet.';
  END IF;
  IF length(v_pw) < 6 THEN
    RAISE EXCEPTION 'Bitte mindestens 6 Zeichen für das Vorstands-Passwort wählen.';
  END IF;

  UPDATE private.mosque_secrets
  SET admin_passcode_hash = crypt(v_pw, gen_salt('bf', 10))
  WHERE id = 1;

  RETURN jsonb_build_object(
    'token', private.sign_admin_token(v_ver),
    'overview', private.build_admin_overview()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_login(p_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_hash text;
  v_ver int;
  v_pw text := left(btrim(coalesce(p_password, '')), 128);
BEGIN
  SELECT admin_passcode_hash, admin_token_version
  INTO v_hash, v_ver
  FROM private.mosque_secrets WHERE id = 1;

  IF v_hash IS NULL OR crypt(v_pw, v_hash) <> v_hash THEN
    RAISE EXCEPTION 'Falsches Vorstands-Passwort.';
  END IF;

  RETURN jsonb_build_object(
    'token', private.sign_admin_token(v_ver),
    'overview', private.build_admin_overview()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_change_password(
  p_token text,
  p_current_password text,
  p_new_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_hash text;
  v_new_ver int;
  v_curr text := left(btrim(coalesce(p_current_password, '')), 128);
  v_next text := left(btrim(coalesce(p_new_password, '')), 128);
BEGIN
  PERFORM private.assert_admin_token(p_token);

  SELECT admin_passcode_hash INTO v_hash FROM private.mosque_secrets WHERE id = 1;
  IF v_hash IS NOT NULL AND crypt(v_curr, v_hash) <> v_hash THEN
    RAISE EXCEPTION 'Das aktuelle Vorstands-Passwort stimmt nicht.';
  END IF;
  IF length(v_next) < 6 THEN
    RAISE EXCEPTION 'Bitte mindestens 6 Zeichen für das neue Passwort wählen.';
  END IF;

  UPDATE private.mosque_secrets
  SET admin_passcode_hash = crypt(v_next, gen_salt('bf', 10)),
      admin_token_version = admin_token_version + 1
  WHERE id = 1
  RETURNING admin_token_version INTO v_new_ver;

  RETURN jsonb_build_object('ok', true, 'token', private.sign_admin_token(v_new_ver));
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_create_upload_ticket(
  p_token text,
  p_ext text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_ext text := lower(btrim(coalesce(p_ext, 'jpg')));
  v_path text;
BEGIN
  PERFORM private.assert_admin_token(p_token);

  IF v_ext = 'jpeg' THEN v_ext := 'jpg'; END IF;
  IF v_ext NOT IN ('png', 'jpg', 'webp') THEN
    RAISE EXCEPTION 'Bitte ein gültiges Bildformat (PNG, JPG oder WebP) auswählen.';
  END IF;

  DELETE FROM private.upload_tickets WHERE expires_at < now();
  v_path := 'img-' || gen_random_uuid()::text || '.' || v_ext;
  INSERT INTO private.upload_tickets (object_path, expires_at)
  VALUES (v_path, now() + interval '2 minutes');

  RETURN jsonb_build_object('objectPath', v_path);
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_save_config(
  p_token text,
  p_settings jsonb DEFAULT NULL,
  p_banner jsonb DEFAULT NULL,
  p_iqama_rules jsonb DEFAULT NULL,
  p_community_pin text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_cfg public.mosque_config%ROWTYPE;
  v_new_settings jsonb;
  v_new_banner jsonb;
  v_new_iqama jsonb;
  v_logo text;
  v_hero text;
  v_ext text;
  v_paypal text;
  v_cat text;
BEGIN
  PERFORM private.assert_admin_token(p_token);
  SELECT * INTO v_cfg FROM public.mosque_config WHERE id = 1;

  v_new_settings := v_cfg.settings;
  IF p_settings IS NOT NULL AND jsonb_typeof(p_settings) = 'object' THEN
    v_paypal := left(btrim(coalesce(p_settings->>'paypalUrl', '')), 200);
    IF length(v_paypal) > 0 AND v_paypal !~* '^https?://' THEN
      RAISE EXCEPTION 'Ungültiger PayPal-Link.';
    END IF;

    v_logo := CASE WHEN p_settings ? 'logoUrl' THEN left(btrim(coalesce(p_settings->>'logoUrl', '')), 400) ELSE NULL END;
    v_hero := CASE WHEN p_settings ? 'heroInteriorImageUrl' THEN left(btrim(coalesce(p_settings->>'heroInteriorImageUrl', '')), 400) ELSE NULL END;
    v_ext := CASE WHEN p_settings ? 'exteriorImageUrl' THEN left(btrim(coalesce(p_settings->>'exteriorImageUrl', '')), 400) ELSE NULL END;

    IF v_logo IS NOT NULL AND length(v_logo) > 0 AND NOT private.is_safe_media_url(v_logo) THEN
      RAISE EXCEPTION 'Ungültige Logo-URL.';
    END IF;
    IF v_hero IS NOT NULL AND length(v_hero) > 0 AND NOT private.is_safe_media_url(v_hero) THEN
      RAISE EXCEPTION 'Ungültige Titelbild-URL.';
    END IF;
    IF v_ext IS NOT NULL AND length(v_ext) > 0 AND NOT private.is_safe_media_url(v_ext) THEN
      RAISE EXCEPTION 'Ungültige Außenbild-URL.';
    END IF;

    v_new_settings := jsonb_build_object(
      'mosqueName', coalesce(nullif(left(btrim(coalesce(p_settings->>'mosqueName', '')), 80), ''), v_cfg.settings->>'mosqueName'),
      'cityQuery', coalesce(nullif(left(btrim(coalesce(p_settings->>'cityQuery', '')), 80), ''), v_cfg.settings->>'cityQuery'),
      'address', coalesce(nullif(left(btrim(coalesce(p_settings->>'address', '')), 140), ''), v_cfg.settings->>'address'),
      'transitInfo', left(btrim(coalesce(p_settings->>'transitInfo', v_cfg.settings->>'transitInfo', '')), 240),
      'parkingInfo', left(btrim(coalesce(p_settings->>'parkingInfo', v_cfg.settings->>'parkingInfo', '')), 300),
      'latitude', coalesce((p_settings->>'latitude')::double precision, (v_cfg.settings->>'latitude')::double precision),
      'longitude', coalesce((p_settings->>'longitude')::double precision, (v_cfg.settings->>'longitude')::double precision),
      'coordinatorWhatsapp', coalesce(nullif(regexp_replace(left(coalesce(p_settings->>'coordinatorWhatsapp', ''), 24), '\D', '', 'g'), ''), v_cfg.settings->>'coordinatorWhatsapp'),
      'iban', coalesce(nullif(left(btrim(coalesce(p_settings->>'iban', '')), 44), ''), v_cfg.settings->>'iban'),
      'accountHolder', coalesce(nullif(left(btrim(coalesce(p_settings->>'accountHolder', '')), 100), ''), v_cfg.settings->>'accountHolder'),
      'bankName', coalesce(nullif(left(btrim(coalesce(p_settings->>'bankName', '')), 80), ''), v_cfg.settings->>'bankName'),
      'paypalUrl', v_paypal,
      'jumuahTime', coalesce(nullif(left(btrim(coalesce(p_settings->>'jumuahTime', '')), 10), ''), v_cfg.settings->>'jumuahTime'),
      'logoUrl', CASE
        WHEN v_logo IS NULL THEN coalesce(v_cfg.settings->>'logoUrl', '/icon.svg')
        WHEN length(v_logo) = 0 THEN '/icon.svg'
        ELSE v_logo
      END,
      'heroInteriorImageUrl', CASE
        WHEN v_hero IS NULL THEN coalesce(v_cfg.settings->>'heroInteriorImageUrl', '/src/assets/images/mosque_hero_interior_1796728477512.jpg')
        WHEN length(v_hero) = 0 THEN '/src/assets/images/mosque_hero_interior_1796728477512.jpg'
        ELSE v_hero
      END,
      'exteriorImageUrl', CASE
        WHEN v_ext IS NULL THEN coalesce(v_cfg.settings->>'exteriorImageUrl', '/src/assets/images/mosque_exterior_welcome_1796728476424.jpg')
        WHEN length(v_ext) = 0 THEN '/src/assets/images/mosque_exterior_welcome_1796728476424.jpg'
        ELSE v_ext
      END
    );
  END IF;

  v_new_banner := v_cfg.banner;
  IF p_banner IS NOT NULL AND jsonb_typeof(p_banner) = 'object' THEN
    v_cat := CASE
      WHEN (p_banner->>'category') IN ('info', 'jumuah', 'eilmeldung', 'janazah') THEN p_banner->>'category'
      ELSE 'info'
    END;
    v_new_banner := jsonb_build_object(
      'active', coalesce((p_banner->>'active')::boolean, false),
      'category', v_cat,
      'title', left(btrim(coalesce(p_banner->>'title', '')), 140),
      'message', left(btrim(coalesce(p_banner->>'message', '')), 400),
      'updatedAt', now()
    );
  END IF;

  v_new_iqama := v_cfg.iqama_rules;
  IF p_iqama_rules IS NOT NULL AND jsonb_typeof(p_iqama_rules) = 'object' THEN
    v_new_iqama := p_iqama_rules;
  END IF;

  UPDATE public.mosque_config
  SET settings = v_new_settings,
      banner = v_new_banner,
      iqama_rules = v_new_iqama
  WHERE id = 1;

  IF p_community_pin IS NOT NULL AND btrim(p_community_pin) ~ '^\d{4}$' THEN
    UPDATE private.mosque_secrets SET community_pin = btrim(p_community_pin) WHERE id = 1;
  END IF;

  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_add_task(
  p_token text,
  p_title text,
  p_category text,
  p_date_label text,
  p_time_window text,
  p_duration_minutes int
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_title text := left(btrim(coalesce(p_title, '')), 100);
  v_date text := left(btrim(coalesce(p_date_label, '')), 40);
  v_time text := left(btrim(coalesce(p_time_window, '')), 40);
  v_cat text := CASE
    WHEN p_category IN ('Gebetsraum', 'Wudu & Sanitär', 'Eingang & Schuhe', 'Küche & Hof', 'Sonstiges')
    THEN p_category ELSE 'Gebetsraum'
  END;
  v_dur int := least(180, greatest(5, coalesce(p_duration_minutes, 25)));
BEGIN
  PERFORM private.assert_admin_token(p_token);
  IF length(v_title) < 3 OR length(v_date) = 0 OR length(v_time) = 0 THEN
    RAISE EXCEPTION 'Bitte Titel, Datum und Zeitfenster angeben.';
  END IF;

  INSERT INTO public.helper_tasks (id, title, category, date_label, time_window, duration_minutes, status, sort_order)
  VALUES ('task-' || left(gen_random_uuid()::text, 8), v_title, v_cat, v_date, v_time, v_dur, 'open', now());

  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_update_task(
  p_token text,
  p_id text,
  p_title text,
  p_category text,
  p_date_label text,
  p_time_window text,
  p_duration_minutes int
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_title text := left(btrim(coalesce(p_title, '')), 100);
  v_date text := left(btrim(coalesce(p_date_label, '')), 40);
  v_time text := left(btrim(coalesce(p_time_window, '')), 40);
  v_cat text := CASE
    WHEN p_category IN ('Gebetsraum', 'Wudu & Sanitär', 'Eingang & Schuhe', 'Küche & Hof', 'Sonstiges')
    THEN p_category ELSE NULL
  END;
  v_dur int := least(180, greatest(5, coalesce(p_duration_minutes, 25)));
BEGIN
  PERFORM private.assert_admin_token(p_token);
  IF length(v_title) < 3 OR length(v_date) = 0 OR length(v_time) = 0 THEN
    RAISE EXCEPTION 'Bitte Titel, Datum und Zeitfenster angeben.';
  END IF;

  UPDATE public.helper_tasks
  SET title = v_title,
      date_label = v_date,
      time_window = v_time,
      category = coalesce(v_cat, category),
      duration_minutes = v_dur
  WHERE id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Aufgabe nicht gefunden.';
  END IF;

  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_reset_task(p_token text, p_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.assert_admin_token(p_token);
  UPDATE public.helper_tasks
  SET status = 'open',
      helper_first_name = NULL,
      helper_phone = NULL,
      claimed_at = NULL,
      completed_at = NULL
  WHERE id = p_id;

  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_reset_all_tasks(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.assert_admin_token(p_token);
  UPDATE public.helper_tasks
  SET status = 'open',
      helper_first_name = NULL,
      helper_phone = NULL,
      claimed_at = NULL,
      completed_at = NULL;

  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_delete_task(p_token text, p_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.assert_admin_token(p_token);
  DELETE FROM public.helper_tasks WHERE id = p_id;
  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_delete_all_tasks(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.assert_admin_token(p_token);
  DELETE FROM public.helper_tasks;
  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_delete_availability(p_token text, p_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.assert_admin_token(p_token);
  DELETE FROM public.helper_availability WHERE id = p_id;
  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_delete_all_availability(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.assert_admin_token(p_token);
  DELETE FROM public.helper_availability;
  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_add_event(
  p_token text,
  p_title text,
  p_date_label text,
  p_time_label text,
  p_category text,
  p_location text,
  p_description text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_title text := left(btrim(coalesce(p_title, '')), 100);
  v_date text := left(btrim(coalesce(p_date_label, '')), 40);
  v_time text := left(btrim(coalesce(p_time_label, '')), 40);
  v_cat text := coalesce(nullif(left(btrim(coalesce(p_category, '')), 40), ''), 'Gemeinschaft');
  v_loc text := coalesce(nullif(left(btrim(coalesce(p_location, '')), 80), ''), 'Gemeindesaal');
  v_desc text := left(btrim(coalesce(p_description, '')), 320);
BEGIN
  PERFORM private.assert_admin_token(p_token);
  IF length(v_title) < 3 OR length(v_date) = 0 OR length(v_time) = 0 THEN
    RAISE EXCEPTION 'Bitte Titel, Datum und Uhrzeit angeben.';
  END IF;

  INSERT INTO public.community_events (id, title, date_label, time_label, category, location, description, rsvp_count)
  VALUES ('evt-' || left(gen_random_uuid()::text, 8), v_title, v_date, v_time, v_cat, v_loc, v_desc, 0);

  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_update_event(
  p_token text,
  p_id text,
  p_title text,
  p_date_label text,
  p_time_label text,
  p_category text,
  p_location text,
  p_description text,
  p_rsvp_count int
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_title text := left(btrim(coalesce(p_title, '')), 100);
  v_date text := left(btrim(coalesce(p_date_label, '')), 40);
  v_time text := left(btrim(coalesce(p_time_label, '')), 40);
BEGIN
  PERFORM private.assert_admin_token(p_token);
  IF length(v_title) < 3 OR length(v_date) = 0 OR length(v_time) = 0 THEN
    RAISE EXCEPTION 'Bitte Titel, Datum und Uhrzeit angeben.';
  END IF;

  UPDATE public.community_events
  SET title = v_title,
      date_label = v_date,
      time_label = v_time,
      category = coalesce(nullif(left(btrim(coalesce(p_category, '')), 40), ''), category),
      location = coalesce(nullif(left(btrim(coalesce(p_location, '')), 80), ''), location),
      description = left(btrim(coalesce(p_description, '')), 320),
      rsvp_count = greatest(0, coalesce(p_rsvp_count, rsvp_count))
  WHERE id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Veranstaltung nicht gefunden.';
  END IF;

  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_delete_event(p_token text, p_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.assert_admin_token(p_token);
  DELETE FROM public.community_events WHERE id = p_id;
  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_add_lost_found(
  p_token text,
  p_title text,
  p_category text,
  p_found_location text,
  p_found_date text,
  p_note text,
  p_image_url text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
DECLARE
  v_title text := left(btrim(coalesce(p_title, '')), 100);
  v_loc text := left(btrim(coalesce(p_found_location, '')), 100);
  v_cat text := coalesce(nullif(left(btrim(coalesce(p_category, '')), 40), ''), 'Alltag');
  v_date text := coalesce(nullif(left(btrim(coalesce(p_found_date, '')), 30), ''), to_char(now(), 'DD.MM.YYYY'));
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 180), '');
  v_raw_img text := left(btrim(coalesce(p_image_url, '')), 400);
  v_img text;
BEGIN
  PERFORM private.assert_admin_token(p_token);
  IF length(v_title) < 2 OR length(v_loc) = 0 THEN
    RAISE EXCEPTION 'Bitte Gegenstand und Fundort angeben.';
  END IF;

  v_img := CASE
    WHEN private.is_safe_media_url(v_raw_img) THEN v_raw_img
    ELSE '/src/assets/images/lost_found_watch_1796728476152.jpg'
  END;

  INSERT INTO public.lost_found_items (id, title, category, found_location, found_date, image_url, note, claimed)
  VALUES ('lf-' || left(gen_random_uuid()::text, 8), v_title, v_cat, v_loc, v_date, v_img, v_note, false);

  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_update_lost_found(
  p_token text,
  p_id text,
  p_title text,
  p_category text,
  p_found_location text,
  p_found_date text,
  p_note text,
  p_image_url text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_title text := left(btrim(coalesce(p_title, '')), 100);
  v_loc text := left(btrim(coalesce(p_found_location, '')), 100);
  v_raw_img text := left(btrim(coalesce(p_image_url, '')), 400);
BEGIN
  PERFORM private.assert_admin_token(p_token);
  IF length(v_title) < 2 OR length(v_loc) = 0 THEN
    RAISE EXCEPTION 'Bitte Gegenstand und Fundort angeben.';
  END IF;

  UPDATE public.lost_found_items
  SET title = v_title,
      category = coalesce(nullif(left(btrim(coalesce(p_category, '')), 40), ''), category),
      found_location = v_loc,
      found_date = coalesce(nullif(left(btrim(coalesce(p_found_date, '')), 30), ''), found_date),
      note = nullif(left(btrim(coalesce(p_note, '')), 180), ''),
      image_url = CASE WHEN private.is_safe_media_url(v_raw_img) THEN v_raw_img ELSE image_url END
  WHERE id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Eintrag nicht gefunden.';
  END IF;

  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_toggle_lost_claimed(p_token text, p_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.assert_admin_token(p_token);
  UPDATE public.lost_found_items SET claimed = NOT claimed WHERE id = p_id;
  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_delete_lost_found(p_token text, p_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.assert_admin_token(p_token);
  DELETE FROM public.lost_found_items WHERE id = p_id;
  RETURN jsonb_build_object(
    'overview', private.build_admin_overview(),
    'publicPayload', public.mosque_public_bootstrap()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_toggle_tour_status(p_token text, p_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.assert_admin_token(p_token);
  UPDATE public.tour_requests
  SET status = CASE WHEN status = 'neu' THEN 'beantwortet' ELSE 'neu' END
  WHERE id = p_id;
  RETURN jsonb_build_object('overview', private.build_admin_overview());
END;
$$;

CREATE OR REPLACE FUNCTION public.mosque_admin_delete_tour_request(p_token text, p_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  PERFORM private.assert_admin_token(p_token);
  DELETE FROM public.tour_requests WHERE id = p_id;
  RETURN jsonb_build_object('overview', private.build_admin_overview());
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Ausführrechte für öffentliche App-Nutzer (anon / authenticated) freigeben
-- ----------------------------------------------------------------------------

GRANT EXECUTE ON FUNCTION public.mosque_check_upload_ticket(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_public_bootstrap() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_verify_pin(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_claim_task(text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_complete_task(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_add_availability(text, text, text, int, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_toggle_event_rsvp(text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_submit_tour_request(text, text, text, int, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_status() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_claim(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_login(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_change_password(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_create_upload_ticket(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_save_config(text, jsonb, jsonb, jsonb, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_add_task(text, text, text, text, text, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_update_task(text, text, text, text, text, text, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_reset_task(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_reset_all_tasks(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_delete_task(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_delete_all_tasks(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_delete_availability(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_delete_all_availability(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_add_event(text, text, text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_update_event(text, text, text, text, text, text, text, text, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_delete_event(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_add_lost_found(text, text, text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_update_lost_found(text, text, text, text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_toggle_lost_claimed(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_delete_lost_found(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_toggle_tour_status(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mosque_admin_delete_tour_request(text, text) TO anon, authenticated;
