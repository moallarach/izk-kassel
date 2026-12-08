# Anleitung: IZK Kassel App kostenlos auf Supabase + Netlify veröffentlichen

Mit dieser Einrichtung läuft die gesamte Gemeinde-App dauerhaft für **0 €** (ohne Kreditkarte), inklusive Helferplan, geschützten Telefonnummern, Vorstands-Dashboard, Logo- & Foto-Upload und PWA-Installation für beliebig viele Mitglieder.

---

## Schritt 1: Kostenlose Supabase-Datenbank einrichten (ca. 3 Min.)

1. Gehe auf **[supabase.com](https://supabase.com)** und melde dich kostenlos an (z. B. mit Google oder E-Mail).
2. Klicke auf **„New Project“**:
   - **Name:** z. B. `izk-kassel`
   - **Database Password:** sicheres Passwort notieren (wird nur für das Supabase-Dashboard gebraucht)
   - **Region:** `Frankfurt (eu-central-1)` (DSGVO-nah & schnell in Deutschland)
3. Warte ca. 1 Minute, bis das Projekt bereit ist.
4. Öffne links im Menü **„SQL Editor“** → **„New query“**.
5. Kopiere den gesamten Inhalt der Datei **`supabase-setup.sql`** aus diesem Projekt in das Feld und klicke auf **„Run“** (unten rechts).
   - *Damit werden automatisch alle Tabellen, der geschützte DSGVO-Zugriff, alle Startdaten für das IZK Kassel sowie der Bild-Speicher (`mosque-media`) eingerichtet.*
6. Öffne links im Menü **„Project Settings“** (Zahnrad) → **„Data API“ / „API Keys“** und kopiere dir zwei Werte:
   - **Project URL** (z. B. `https://xyz123.supabase.co`)
   - **anon / public key** (niemals den `service_role` Key verwenden!)

---

## Schritt 2: App auf Netlify veröffentlichen (ca. 2 Min.)

1. Lade das Projekt zu **GitHub** hoch (oder verbinde das Repo direkt) und melde dich kostenlos auf **[netlify.com](https://netlify.com)** an.
2. Klicke auf **„Add new site“** → **„Import an existing project“** und wähle dein Repository.
   - Die Datei `netlify.toml` stellt Build-Befehl (`npm run build`) und Zielordner (`dist`) bereits automatisch ein.
3. Klicke vor dem ersten Deploy auf **„Add environment variables“** (oder nach dem Import unter *Site configuration → Environment variables*) und trage die zwei Werte aus Supabase ein:
   - `VITE_SUPABASE_URL` = deine Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = dein Supabase `anon` public Key
4. Klicke auf **„Deploy site“** (oder nach Nachtragen der Variablen unter *Deploys → Trigger deploy → Clear cache and deploy site*).

---

## Schritt 3: Vorstands-Passwort festlegen & Link teilen

1. Öffne deine neue Netlify-URL (z. B. `https://izk-kassel.netlify.app`).
2. Tippe oben rechts auf **„Vorstand“** — beim allerersten Öffnen legst du dort direkt euer Vorstands-Passwort fest.
3. Teile den Link anschließend einfach in eurer Gemeinde-WhatsApp-Gruppe! Mitglieder können die Seite direkt über **„App installieren“** (bzw. *Teilen → Zum Home-Bildschirm*) auf dem Smartphone speichern.
