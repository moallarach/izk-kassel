import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { loadDatabase, saveDatabase, toAdminPayload, toPublicPayload } from './src/server/store.ts';
import type { AdminTask, CommunityEvent, IqamaRulesMap, LostFoundItem } from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
const MAX_UPLOAD_BYTES = Math.floor(2.5 * 1024 * 1024);

function safeString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isSafeMediaUrl(val: string): boolean {
  if (!val) return false;
  if (val.startsWith('/src/assets/') || val.startsWith('/')) {
    return !val.startsWith('//');
  }
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeExternalUrl(val: string): boolean {
  if (!val) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signAdminToken(tokenVersion = 1): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', v: tokenVersion, exp: Date.now() + TOKEN_TTL_MS }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string, expectedVersion = 1): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      role?: string;
      v?: number;
      exp?: number;
    };
    const tokenVersion = typeof decoded.v === 'number' ? decoded.v : 1;
    return (
      decoded.role === 'admin' &&
      tokenVersion === expectedVersion &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const db = loadDatabase();
  const currentVersion = db.adminTokenVersion ?? 1;
  if (!token || !verifyAdminToken(token, currentVersion)) {
    res.status(401).json({ error: 'Nicht autorisiert. Bitte als Vorstand anmelden.' });
    return;
  }
  next();
}

function verifyCommunityPin(providedPin: unknown, configuredPin: string): boolean {
  const clean = safeString(providedPin, 12);
  if (!/^\d{4}$/.test(clean)) return false;
  return timingSafeEqualStr(clean, configuredPin);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Ensure DB & uploads directories initialize cleanly
  loadDatabase();
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  // Serve uploaded raster images safely (confinement + strict filename regex + nosniff)
  app.get('/uploads/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!/^img-[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/.test(filename)) {
      res.status(404).end();
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
  });

  // Public bootstrap (DSGVO-safe: strips all phone numbers, PIN, and admin hash)
  app.get('/api/bootstrap', (_req, res) => {
    const db = loadDatabase();
    res.json(toPublicPayload(db));
  });

  // Verify 4-digit community PIN
  app.post('/api/pin/verify', (req, res) => {
    const db = loadDatabase();
    const valid = verifyCommunityPin(req.body?.pin, db.communityPin);
    if (!valid) {
      res.status(403).json({ valid: false, error: 'Der 4-stellige Gemeinde-PIN stimmt leider nicht.' });
      return;
    }
    res.json({ valid: true });
  });

  // Claim a helper task (requires valid 4-digit community PIN)
  app.post('/api/tasks/:id/claim', (req, res) => {
    const db = loadDatabase();
    if (!verifyCommunityPin(req.body?.pin, db.communityPin)) {
      res.status(403).json({ error: 'Ungültiger Gemeinde-PIN.' });
      return;
    }
    const taskId = safeString(req.params.id, 64);
    const firstName = safeString(req.body?.firstName, 40);
    const phone = safeString(req.body?.phone, 32);

    if (firstName.length < 2 || phone.length < 6) {
      res.status(400).json({ error: 'Bitte Vorname und eine gültige Handynummer angeben.' });
      return;
    }

    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) {
      res.status(404).json({ error: 'Aufgabe wurde nicht gefunden.' });
      return;
    }
    if (task.status !== 'open') {
      res.status(409).json({ error: 'Diese Aufgabe wurde bereits übernommen oder erledigt.' });
      return;
    }

    task.status = 'claimed';
    task.helperFirstName = firstName;
    task.helperPhone = phone;
    task.claimedAt = new Date().toISOString();
    saveDatabase(db);

    res.json({ payload: toPublicPayload(db) });
  });

  // Mark a helper task as completed (requires valid 4-digit community PIN)
  app.post('/api/tasks/:id/complete', (req, res) => {
    const db = loadDatabase();
    if (!verifyCommunityPin(req.body?.pin, db.communityPin)) {
      res.status(403).json({ error: 'Ungültiger Gemeinde-PIN.' });
      return;
    }
    const taskId = safeString(req.params.id, 64);
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) {
      res.status(404).json({ error: 'Aufgabe wurde nicht gefunden.' });
      return;
    }

    task.status = 'done';
    task.completedAt = new Date().toISOString();
    if (!task.helperFirstName && req.body?.firstName) {
      task.helperFirstName = safeString(req.body.firstName, 40);
    }
    saveDatabase(db);

    res.json({ payload: toPublicPayload(db) });
  });

  // Submit free availability slot ("Freie Zeit eintragen")
  app.post('/api/availability', (req, res) => {
    const db = loadDatabase();
    if (!verifyCommunityPin(req.body?.pin, db.communityPin)) {
      res.status(403).json({ error: 'Ungültiger Gemeinde-PIN.' });
      return;
    }
    const weekday = safeString(req.body?.weekday, 24);
    const timeRange = safeString(req.body?.timeRange, 40);
    const firstName = safeString(req.body?.firstName, 40);
    const phone = safeString(req.body?.phone, 32);
    const note = safeString(req.body?.note, 140);
    const durationMinutes = Number(req.body?.durationMinutes);

    if (!weekday || !timeRange || firstName.length < 2 || phone.length < 6) {
      res.status(400).json({ error: 'Bitte alle Pflichtfelder ausfüllen.' });
      return;
    }

    const boundedDuration = Number.isFinite(durationMinutes)
      ? Math.min(240, Math.max(15, Math.round(durationMinutes)))
      : 45;

    db.availability.unshift({
      id: `avail-${crypto.randomUUID().slice(0, 8)}`,
      weekday,
      timeRange,
      durationMinutes: boundedDuration,
      helperFirstName: firstName,
      helperPhone: phone,
      note: note || undefined,
      createdAt: new Date().toISOString(),
    });
    if (db.availability.length > 40) {
      db.availability = db.availability.slice(0, 40);
    }
    saveDatabase(db);

    res.json({ payload: toPublicPayload(db) });
  });

  // Toggle event RSVP ("Ich komme vorbei")
  app.post('/api/events/:id/rsvp', (req, res) => {
    const db = loadDatabase();
    const eventId = safeString(req.params.id, 64);
    const delta = req.body?.attending === false ? -1 : 1;
    const evt = db.events.find((e) => e.id === eventId);
    if (!evt) {
      res.status(404).json({ error: 'Veranstaltung nicht gefunden.' });
      return;
    }
    evt.rsvpCount = Math.max(0, evt.rsvpCount + delta);
    saveDatabase(db);
    res.json({ payload: toPublicPayload(db) });
  });

  // Submit mosque tour / contact request (public, stored for admin only)
  app.post('/api/tour-requests', (req, res) => {
    const db = loadDatabase();
    const nameOrGroup = safeString(req.body?.nameOrGroup, 80);
    const contact = safeString(req.body?.contact, 80);
    const preferredDate = safeString(req.body?.preferredDate, 40);
    const message = safeString(req.body?.message, 500);
    const groupSize = Number(req.body?.groupSize);

    if (nameOrGroup.length < 2 || contact.length < 4) {
      res.status(400).json({ error: 'Bitte Name/Gruppe und eine Kontaktmöglichkeit angeben.' });
      return;
    }

    db.tourRequests.unshift({
      id: `tour-${crypto.randomUUID().slice(0, 8)}`,
      nameOrGroup,
      contact,
      preferredDate: preferredDate || 'Nach Absprache',
      groupSize: Number.isFinite(groupSize) ? Math.min(200, Math.max(1, Math.round(groupSize))) : 1,
      message,
      createdAt: new Date().toISOString(),
      status: 'neu',
    });
    if (db.tourRequests.length > 100) {
      db.tourRequests = db.tourRequests.slice(0, 100);
    }
    saveDatabase(db);

    res.json({ ok: true });
  });

  // Admin authentication status
  app.get('/api/admin/status', (_req, res) => {
    const db = loadDatabase();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const usesEnvPasscode = envPasscode.length > 0;
    const needsBootstrap = !usesEnvPasscode && !db.adminPasscodeHash;
    res.json({ needsBootstrap, usesEnvPasscode });
  });

  // First-run admin password setup (only when ADMIN_PASSCODE env is unset and no hash saved yet)
  app.post('/api/admin/claim', (req, res) => {
    const db = loadDatabase();
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0 || db.adminPasscodeHash) {
      res.status(409).json({ error: 'Admin-Passwort wurde bereits eingerichtet.' });
      return;
    }
    const password = safeString(req.body?.password, 128);
    if (password.length < 6) {
      res.status(400).json({ error: 'Bitte mindestens 6 Zeichen für das Vorstands-Passwort wählen.' });
      return;
    }
    db.adminPasscodeHash = hashPassword(password);
    db.adminTokenVersion = db.adminTokenVersion ?? 1;
    saveDatabase(db);
    res.json({ token: signAdminToken(db.adminTokenVersion), overview: toAdminPayload(db) });
  });

  // Admin login
  app.post('/api/admin/login', (req, res) => {
    const db = loadDatabase();
    const password = safeString(req.body?.password, 128);
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();

    let authorized = false;
    if (envPasscode.length > 0) {
      authorized = timingSafeEqualStr(password, envPasscode);
    } else if (db.adminPasscodeHash) {
      authorized = verifyPasswordHash(password, db.adminPasscodeHash);
    }

    if (!authorized) {
      res.status(401).json({ error: 'Falsches Vorstands-Passwort.' });
      return;
    }
    res.json({ token: signAdminToken(db.adminTokenVersion ?? 1), overview: toAdminPayload(db) });
  });

  // Admin full overview (includes PII phone numbers & tour requests)
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const db = loadDatabase();
    res.json(toAdminPayload(db));
  });

  // Admin raster image upload (PNG/JPG/WEBP only — no SVG)
  app.post('/api/admin/upload-image', requireAdmin, (req, res) => {
    const rawDataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(rawDataUrl);
    if (!match) {
      res.status(400).json({
        error: 'Bitte ein gültiges Bildformat (PNG, JPG oder WebP) auswählen.',
      });
      return;
    }

    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const buffer = Buffer.from(match[2], 'base64');

    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({
        error: 'Das Bild ist zu groß (maximal 2,5 MB nach Komprimierung).',
      });
      return;
    }

    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const filename = `img-${crypto.randomUUID()}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Ungültiger Dateipfad.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.json({ url: `/uploads/${filename}` });
  });

  // Admin update settings, banner, iqamaRules, and community PIN
  app.put('/api/admin/config', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const { settings, banner, iqamaRules, communityPin } = req.body ?? {};

    if (settings && typeof settings === 'object') {
      const paypalUrl = safeString(settings.paypalUrl, 200);
      if (paypalUrl && !isSafeExternalUrl(paypalUrl)) {
        res.status(400).json({ error: 'Ungültiger PayPal-Link.' });
        return;
      }

      const rawLogo = typeof settings.logoUrl === 'string' ? safeString(settings.logoUrl, 300) : undefined;
      const rawHero =
        typeof settings.heroInteriorImageUrl === 'string'
          ? safeString(settings.heroInteriorImageUrl, 300)
          : undefined;
      const rawExterior =
        typeof settings.exteriorImageUrl === 'string'
          ? safeString(settings.exteriorImageUrl, 300)
          : undefined;

      if (rawLogo && !isSafeMediaUrl(rawLogo)) {
        res.status(400).json({ error: 'Ungültige Logo-URL.' });
        return;
      }
      if (rawHero && !isSafeMediaUrl(rawHero)) {
        res.status(400).json({ error: 'Ungültige Titelbild-URL.' });
        return;
      }
      if (rawExterior && !isSafeMediaUrl(rawExterior)) {
        res.status(400).json({ error: 'Ungültige Außenbild-URL.' });
        return;
      }

      db.settings = {
        mosqueName: safeString(settings.mosqueName, 80) || db.settings.mosqueName,
        cityQuery: safeString(settings.cityQuery, 80) || db.settings.cityQuery,
        address: safeString(settings.address, 140) || db.settings.address,
        transitInfo: safeString(settings.transitInfo, 240),
        parkingInfo: safeString(settings.parkingInfo, 300),
        latitude: Number.isFinite(Number(settings.latitude)) ? Number(settings.latitude) : db.settings.latitude,
        longitude: Number.isFinite(Number(settings.longitude)) ? Number(settings.longitude) : db.settings.longitude,
        coordinatorWhatsapp: safeString(settings.coordinatorWhatsapp, 24).replace(/[^\d]/g, '') || db.settings.coordinatorWhatsapp,
        iban: safeString(settings.iban, 44) || db.settings.iban,
        accountHolder: safeString(settings.accountHolder, 100) || db.settings.accountHolder,
        bankName: safeString(settings.bankName, 80) || db.settings.bankName,
        paypalUrl,
        jumuahTime: safeString(settings.jumuahTime, 10) || db.settings.jumuahTime,
        logoUrl:
          rawLogo === undefined
            ? db.settings.logoUrl || '/icon.svg'
            : rawLogo || '/icon.svg',
        heroInteriorImageUrl:
          rawHero === undefined
            ? db.settings.heroInteriorImageUrl || '/src/assets/images/mosque_hero_interior_1796728477512.jpg'
            : rawHero || '/src/assets/images/mosque_hero_interior_1796728477512.jpg',
        exteriorImageUrl:
          rawExterior === undefined
            ? db.settings.exteriorImageUrl || '/src/assets/images/mosque_exterior_welcome_1796728476424.jpg'
            : rawExterior || '/src/assets/images/mosque_exterior_welcome_1796728476424.jpg',
      };
    }

    if (banner && typeof banner === 'object') {
      const allowedCats = ['info', 'jumuah', 'eilmeldung', 'janazah'] as const;
      const cat = allowedCats.includes(banner.category) ? banner.category : 'info';
      db.banner = {
        active: Boolean(banner.active),
        category: cat,
        title: safeString(banner.title, 140),
        message: safeString(banner.message, 400),
        updatedAt: new Date().toISOString(),
      };
    }

    if (iqamaRules && typeof iqamaRules === 'object') {
      const keys: Array<keyof IqamaRulesMap> = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
      for (const key of keys) {
        const rule = iqamaRules[key];
        if (rule && typeof rule === 'object') {
          db.iqamaRules[key] = {
            mode: rule.mode === 'fixed' ? 'fixed' : 'offset',
            offsetMinutes: Math.min(90, Math.max(0, Number(rule.offsetMinutes) || 0)),
            fixedTime: /^\d{2}:\d{2}$/.test(String(rule.fixedTime || ''))
              ? String(rule.fixedTime)
              : db.iqamaRules[key].fixedTime,
          };
        }
      }
    }

    if (typeof communityPin === 'string' && /^\d{4}$/.test(communityPin.trim())) {
      db.communityPin = communityPin.trim();
    }

    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  // Admin tasks management
  app.post('/api/admin/tasks', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const title = safeString(req.body?.title, 100);
    const dateLabel = safeString(req.body?.dateLabel, 40);
    const timeWindow = safeString(req.body?.timeWindow, 40);
    const durationMinutes = Number(req.body?.durationMinutes);
    const allowedCats: AdminTask['category'][] = [
      'Gebetsraum',
      'Wudu & Sanitär',
      'Eingang & Schuhe',
      'Küche & Hof',
      'Sonstiges',
    ];
    const category = allowedCats.includes(req.body?.category) ? req.body.category : 'Gebetsraum';

    if (title.length < 3 || !dateLabel || !timeWindow) {
      res.status(400).json({ error: 'Bitte Titel, Datum und Zeitfenster angeben.' });
      return;
    }

    db.tasks.unshift({
      id: `task-${crypto.randomUUID().slice(0, 8)}`,
      title,
      category,
      dateLabel,
      timeWindow,
      durationMinutes: Number.isFinite(durationMinutes)
        ? Math.min(180, Math.max(5, Math.round(durationMinutes)))
        : 25,
      status: 'open',
    });
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.post('/api/admin/tasks/reset-all', requireAdmin, (_req, res) => {
    const db = loadDatabase();
    db.tasks = db.tasks.map((task) => {
      const {
        helperFirstName: _name,
        helperPhone: _phone,
        claimedAt: _claimed,
        completedAt: _completed,
        ...rest
      } = task;
      return {
        ...rest,
        status: 'open',
      };
    });
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.delete('/api/admin/tasks', requireAdmin, (_req, res) => {
    const db = loadDatabase();
    db.tasks = [];
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.put('/api/admin/tasks/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const task = db.tasks.find((t) => t.id === safeString(req.params.id, 64));
    if (!task) {
      res.status(404).json({ error: 'Aufgabe nicht gefunden.' });
      return;
    }
    const title = safeString(req.body?.title, 100);
    const dateLabel = safeString(req.body?.dateLabel, 40);
    const timeWindow = safeString(req.body?.timeWindow, 40);
    const durationMinutes = Number(req.body?.durationMinutes);
    const allowedCats: AdminTask['category'][] = [
      'Gebetsraum',
      'Wudu & Sanitär',
      'Eingang & Schuhe',
      'Küche & Hof',
      'Sonstiges',
    ];
    if (title.length < 3 || !dateLabel || !timeWindow) {
      res.status(400).json({ error: 'Bitte Titel, Datum und Zeitfenster angeben.' });
      return;
    }
    task.title = title;
    task.dateLabel = dateLabel;
    task.timeWindow = timeWindow;
    if (allowedCats.includes(req.body?.category)) {
      task.category = req.body.category;
    }
    if (Number.isFinite(durationMinutes)) {
      task.durationMinutes = Math.min(180, Math.max(5, Math.round(durationMinutes)));
    }
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.post('/api/admin/tasks/:id/reset', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const task = db.tasks.find((t) => t.id === safeString(req.params.id, 64));
    if (!task) {
      res.status(404).json({ error: 'Aufgabe nicht gefunden.' });
      return;
    }
    task.status = 'open';
    delete task.helperFirstName;
    delete task.helperPhone;
    delete task.claimedAt;
    delete task.completedAt;
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.delete('/api/admin/tasks/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.tasks = db.tasks.filter((t) => t.id !== safeString(req.params.id, 64));
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.delete('/api/admin/availability', requireAdmin, (_req, res) => {
    const db = loadDatabase();
    db.availability = [];
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.delete('/api/admin/availability/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.availability = db.availability.filter((a) => a.id !== safeString(req.params.id, 64));
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  // Admin events management
  app.post('/api/admin/events', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const title = safeString(req.body?.title, 100);
    const dateLabel = safeString(req.body?.dateLabel, 40);
    const timeLabel = safeString(req.body?.timeLabel, 40);
    const category = safeString(req.body?.category, 40) || 'Gemeinschaft';
    const location = safeString(req.body?.location, 80) || 'Gemeindesaal';
    const description = safeString(req.body?.description, 320);

    if (title.length < 3 || !dateLabel || !timeLabel) {
      res.status(400).json({ error: 'Bitte Titel, Datum und Uhrzeit angeben.' });
      return;
    }

    const newEvent: CommunityEvent = {
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      title,
      dateLabel,
      timeLabel,
      category,
      location,
      description,
      rsvpCount: 0,
    };
    db.events.unshift(newEvent);
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.put('/api/admin/events/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const evt = db.events.find((e) => e.id === safeString(req.params.id, 64));
    if (!evt) {
      res.status(404).json({ error: 'Veranstaltung nicht gefunden.' });
      return;
    }
    const title = safeString(req.body?.title, 100);
    const dateLabel = safeString(req.body?.dateLabel, 40);
    const timeLabel = safeString(req.body?.timeLabel, 40);
    if (title.length < 3 || !dateLabel || !timeLabel) {
      res.status(400).json({ error: 'Bitte Titel, Datum und Uhrzeit angeben.' });
      return;
    }
    evt.title = title;
    evt.dateLabel = dateLabel;
    evt.timeLabel = timeLabel;
    evt.category = safeString(req.body?.category, 40) || evt.category;
    evt.location = safeString(req.body?.location, 80) || evt.location;
    evt.description = safeString(req.body?.description, 320);
    if (Number.isFinite(Number(req.body?.rsvpCount))) {
      evt.rsvpCount = Math.max(0, Math.round(Number(req.body.rsvpCount)));
    }
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.delete('/api/admin/events/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.events = db.events.filter((e) => e.id !== safeString(req.params.id, 64));
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  // Admin lost & found management
  app.post('/api/admin/lost-found', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const title = safeString(req.body?.title, 100);
    const category = safeString(req.body?.category, 40) || 'Alltag';
    const foundLocation = safeString(req.body?.foundLocation, 100);
    const foundDate = safeString(req.body?.foundDate, 30);
    const note = safeString(req.body?.note, 180);
    const rawImageUrl = safeString(req.body?.imageUrl, 300);
    const imageUrl = isSafeMediaUrl(rawImageUrl)
      ? rawImageUrl
      : '/src/assets/images/lost_found_watch_1796728476152.jpg';

    if (title.length < 2 || !foundLocation) {
      res.status(400).json({ error: 'Bitte Gegenstand und Fundort angeben.' });
      return;
    }

    const item: LostFoundItem = {
      id: `lf-${crypto.randomUUID().slice(0, 8)}`,
      title,
      category,
      foundLocation,
      foundDate: foundDate || new Date().toLocaleDateString('de-DE'),
      imageUrl,
      note: note || undefined,
      claimed: false,
    };
    db.lostFound.unshift(item);
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.put('/api/admin/lost-found/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const item = db.lostFound.find((l) => l.id === safeString(req.params.id, 64));
    if (!item) {
      res.status(404).json({ error: 'Eintrag nicht gefunden.' });
      return;
    }
    const title = safeString(req.body?.title, 100);
    const foundLocation = safeString(req.body?.foundLocation, 100);
    if (title.length < 2 || !foundLocation) {
      res.status(400).json({ error: 'Bitte Gegenstand und Fundort angeben.' });
      return;
    }
    item.title = title;
    item.category = safeString(req.body?.category, 40) || item.category;
    item.foundLocation = foundLocation;
    item.foundDate = safeString(req.body?.foundDate, 30) || item.foundDate;
    const note = safeString(req.body?.note, 180);
    item.note = note || undefined;
    const rawImageUrl = safeString(req.body?.imageUrl, 300);
    if (rawImageUrl && isSafeMediaUrl(rawImageUrl)) {
      item.imageUrl = rawImageUrl;
    }
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.post('/api/admin/lost-found/:id/toggle-claimed', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const item = db.lostFound.find((l) => l.id === safeString(req.params.id, 64));
    if (!item) {
      res.status(404).json({ error: 'Eintrag nicht gefunden.' });
      return;
    }
    item.claimed = !item.claimed;
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.delete('/api/admin/lost-found/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.lostFound = db.lostFound.filter((l) => l.id !== safeString(req.params.id, 64));
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db), publicPayload: toPublicPayload(db) });
  });

  app.post('/api/admin/tour-requests/:id/status', requireAdmin, (req, res) => {
    const db = loadDatabase();
    const item = db.tourRequests.find((t) => t.id === safeString(req.params.id, 64));
    if (!item) {
      res.status(404).json({ error: 'Anfrage nicht gefunden.' });
      return;
    }
    item.status = item.status === 'neu' ? 'beantwortet' : 'neu';
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db) });
  });

  app.delete('/api/admin/tour-requests/:id', requireAdmin, (req, res) => {
    const db = loadDatabase();
    db.tourRequests = db.tourRequests.filter((t) => t.id !== safeString(req.params.id, 64));
    saveDatabase(db);
    res.json({ overview: toAdminPayload(db) });
  });

  app.post('/api/admin/change-password', requireAdmin, (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      res.status(400).json({
        error: 'Das Passwort wird aktuell über die Server-Umgebungsvariable ADMIN_PASSCODE gesteuert.',
      });
      return;
    }
    const db = loadDatabase();
    const currentPassword = safeString(req.body?.currentPassword, 128);
    const newPassword = safeString(req.body?.newPassword, 128);

    if (db.adminPasscodeHash && !verifyPasswordHash(currentPassword, db.adminPasscodeHash)) {
      res.status(403).json({ error: 'Das aktuelle Vorstands-Passwort stimmt nicht.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Bitte mindestens 6 Zeichen für das neue Passwort wählen.' });
      return;
    }

    db.adminPasscodeHash = hashPassword(newPassword);
    db.adminTokenVersion = (db.adminTokenVersion ?? 1) + 1;
    saveDatabase(db);
    res.json({ ok: true, token: signAdminToken(db.adminTokenVersion) });
  });

  // Vite middleware in dev, static serving in production
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distPath)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IZK Kassel Gemeinde App running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
