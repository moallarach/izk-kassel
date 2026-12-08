import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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

function cleanEnv(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^['"]|['"]$/g, '').trim();
}

function isValidHttpUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const SUPABASE_URL = cleanEnv(import.meta.env.VITE_SUPABASE_URL);
const SUPABASE_ANON_KEY = cleanEnv(import.meta.env.VITE_SUPABASE_ANON_KEY);

export const isSupabaseMode = Boolean(isValidHttpUrl(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 0);
export const hasIncompleteSupabaseConfig = Boolean((SUPABASE_URL || SUPABASE_ANON_KEY) && !isSupabaseMode);

let supabaseClient: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!isSupabaseMode) {
    throw new Error('Supabase-Konfiguration ist unvollständig oder ungültig.');
  }
  if (!supabaseClient) {
    supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return supabaseClient;
}

async function callRpc<T>(fnName: string, params?: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().rpc(fnName, params);
  if (error) {
    throw new Error(error.message || 'Anfrage an Datenbank fehlgeschlagen.');
  }
  return data as T;
}

async function callRest<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const errMsg =
      json && typeof json === 'object' && 'error' in json && typeof (json as { error?: unknown }).error === 'string'
        ? (json as { error: string }).error
        : 'Anfrage fehlgeschlagen.';
    throw new Error(errMsg);
  }

  if (
    json === null ||
    typeof json !== 'object' ||
    (!contentType.includes('application/json') && text.trimStart().startsWith('<'))
  ) {
    throw new Error('Datenbank-Verbindung nicht aktiv (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY fehlen im Build).');
  }

  return json as T;
}

export async function fetchBootstrap(): Promise<BootstrapPayload> {
  const payload = isSupabaseMode
    ? await callRpc<BootstrapPayload>('mosque_public_bootstrap')
    : await callRest<BootstrapPayload>('/api/bootstrap');

  if (!payload || typeof payload !== 'object' || !payload.settings || typeof payload.settings !== 'object') {
    throw new Error('Ungültige Startdaten vom Server erhalten.');
  }

  return payload;
}

export async function verifyCommunityPin(pin: string): Promise<{ valid: boolean; error?: string }> {
  if (isSupabaseMode) {
    return callRpc<{ valid: boolean; error?: string }>('mosque_verify_pin', { p_pin: pin });
  }
  const res = await fetch('/api/pin/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  const json = await res.json().catch(() => ({}));
  return {
    valid: Boolean(res.ok && json.valid),
    error: json.error,
  };
}

export async function claimHelperTask(params: {
  pin: string;
  taskId: string;
  firstName: string;
  phone: string;
}): Promise<{ payload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc<{ payload: BootstrapPayload }>('mosque_claim_task', {
      p_pin: params.pin,
      p_task_id: params.taskId,
      p_first_name: params.firstName,
      p_phone: params.phone,
    });
  }
  return callRest<{ payload: BootstrapPayload }>(
    `/api/tasks/${encodeURIComponent(params.taskId)}/claim`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pin: params.pin,
        firstName: params.firstName,
        phone: params.phone,
      }),
    }
  );
}

export async function completeHelperTask(params: {
  pin: string;
  taskId: string;
  firstName?: string;
}): Promise<{ payload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc<{ payload: BootstrapPayload }>('mosque_complete_task', {
      p_pin: params.pin,
      p_task_id: params.taskId,
      p_first_name: params.firstName || null,
    });
  }
  return callRest<{ payload: BootstrapPayload }>(
    `/api/tasks/${encodeURIComponent(params.taskId)}/complete`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: params.pin, firstName: params.firstName }),
    }
  );
}

export async function addAvailabilitySlot(params: {
  pin: string;
  weekday: string;
  timeRange: string;
  durationMinutes: number;
  firstName: string;
  phone: string;
  note?: string;
}): Promise<{ payload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc<{ payload: BootstrapPayload }>('mosque_add_availability', {
      p_pin: params.pin,
      p_weekday: params.weekday,
      p_time_range: params.timeRange,
      p_duration_minutes: params.durationMinutes,
      p_first_name: params.firstName,
      p_phone: params.phone,
      p_note: params.note || null,
    });
  }
  return callRest<{ payload: BootstrapPayload }>('/api/availability', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
}

export async function toggleEventRsvp(
  eventId: string,
  attending: boolean
): Promise<{ payload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc<{ payload: BootstrapPayload }>('mosque_toggle_event_rsvp', {
      p_event_id: eventId,
      p_attending: attending,
    });
  }
  return callRest<{ payload: BootstrapPayload }>(
    `/api/events/${encodeURIComponent(eventId)}/rsvp`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attending }),
    }
  );
}

export async function submitTourRequest(params: {
  nameOrGroup: string;
  contact: string;
  preferredDate: string;
  groupSize: number;
  message: string;
}): Promise<void> {
  if (isSupabaseMode) {
    await callRpc('mosque_submit_tour_request', {
      p_name_or_group: params.nameOrGroup,
      p_contact: params.contact,
      p_preferred_date: params.preferredDate,
      p_group_size: params.groupSize,
      p_message: params.message,
    });
    return;
  }
  await callRest('/api/tour-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
}

// ----------------------------------------------------------------------------
// Admin / Vorstand API
// ----------------------------------------------------------------------------

export async function fetchAdminStatus(): Promise<{
  needsBootstrap: boolean;
  usesEnvPasscode: boolean;
}> {
  if (isSupabaseMode) {
    return callRpc<{ needsBootstrap: boolean; usesEnvPasscode: boolean }>('mosque_admin_status');
  }
  return callRest<{ needsBootstrap: boolean; usesEnvPasscode: boolean }>('/api/admin/status');
}

export async function claimAdminPassword(
  password: string
): Promise<{ token: string; overview: AdminOverviewPayload }> {
  if (isSupabaseMode) {
    return callRpc<{ token: string; overview: AdminOverviewPayload }>('mosque_admin_claim', {
      p_password: password,
    });
  }
  return callRest<{ token: string; overview: AdminOverviewPayload }>('/api/admin/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
}

export async function loginAdmin(
  password: string
): Promise<{ token: string; overview: AdminOverviewPayload }> {
  if (isSupabaseMode) {
    return callRpc<{ token: string; overview: AdminOverviewPayload }>('mosque_admin_login', {
      p_password: password,
    });
  }
  return callRest<{ token: string; overview: AdminOverviewPayload }>('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
}

export async function changeAdminPassword(
  token: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; token?: string }> {
  if (isSupabaseMode) {
    return callRpc<{ ok: boolean; token?: string }>('mosque_admin_change_password', {
      p_token: token,
      p_current_password: currentPassword,
      p_new_password: newPassword,
    });
  }
  return callRest<{ ok: boolean; token?: string }>('/api/admin/change-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function saveAdminConfig(
  token: string,
  body: {
    settings?: MosqueSettings | null;
    banner?: AnnouncementBanner | null;
    iqamaRules?: IqamaRulesMap | null;
    communityPin?: string;
  }
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }>(
      'mosque_admin_save_config',
      {
        p_token: token,
        p_settings: body.settings ?? null,
        p_banner: body.banner ?? null,
        p_iqama_rules: body.iqamaRules ?? null,
        p_community_pin: body.communityPin ?? null,
      }
    );
  }
  return callRest<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }>(
    '/api/admin/config',
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    }
  );
}

export async function adminAddTask(
  token: string,
  body: {
    title: string;
    category: AdminTask['category'];
    dateLabel: string;
    timeWindow: string;
    durationMinutes: number;
  }
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_add_task', {
      p_token: token,
      p_title: body.title,
      p_category: body.category,
      p_date_label: body.dateLabel,
      p_time_window: body.timeWindow,
      p_duration_minutes: body.durationMinutes,
    });
  }
  return callRest('/api/admin/tasks', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
}

export async function adminUpdateTask(
  token: string,
  task: AdminTask
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_update_task', {
      p_token: token,
      p_id: task.id,
      p_title: task.title,
      p_category: task.category,
      p_date_label: task.dateLabel,
      p_time_window: task.timeWindow,
      p_duration_minutes: task.durationMinutes,
    });
  }
  return callRest(`/api/admin/tasks/${encodeURIComponent(task.id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(task),
  });
}

export async function adminResetTask(
  token: string,
  id: string
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_reset_task', { p_token: token, p_id: id });
  }
  return callRest(`/api/admin/tasks/${encodeURIComponent(id)}/reset`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminResetAllTasks(
  token: string
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_reset_all_tasks', { p_token: token });
  }
  return callRest('/api/admin/tasks/reset-all', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminDeleteTask(
  token: string,
  id: string
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_delete_task', { p_token: token, p_id: id });
  }
  return callRest(`/api/admin/tasks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminDeleteAllTasks(
  token: string
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_delete_all_tasks', { p_token: token });
  }
  return callRest('/api/admin/tasks', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminDeleteAvailability(
  token: string,
  id: string
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_delete_availability', { p_token: token, p_id: id });
  }
  return callRest(`/api/admin/availability/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminDeleteAllAvailability(
  token: string
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_delete_all_availability', { p_token: token });
  }
  return callRest('/api/admin/availability', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminAddEvent(
  token: string,
  body: {
    title: string;
    dateLabel: string;
    timeLabel: string;
    category: string;
    location: string;
    description: string;
  }
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_add_event', {
      p_token: token,
      p_title: body.title,
      p_date_label: body.dateLabel,
      p_time_label: body.timeLabel,
      p_category: body.category,
      p_location: body.location,
      p_description: body.description,
    });
  }
  return callRest('/api/admin/events', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
}

export async function adminUpdateEvent(
  token: string,
  evt: CommunityEvent
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_update_event', {
      p_token: token,
      p_id: evt.id,
      p_title: evt.title,
      p_date_label: evt.dateLabel,
      p_time_label: evt.timeLabel,
      p_category: evt.category,
      p_location: evt.location,
      p_description: evt.description,
      p_rsvp_count: evt.rsvpCount,
    });
  }
  return callRest(`/api/admin/events/${encodeURIComponent(evt.id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(evt),
  });
}

export async function adminDeleteEvent(
  token: string,
  id: string
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_delete_event', { p_token: token, p_id: id });
  }
  return callRest(`/api/admin/events/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminAddLostFound(
  token: string,
  body: {
    title: string;
    category: string;
    foundLocation: string;
    note: string;
    imageUrl: string;
  }
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_add_lost_found', {
      p_token: token,
      p_title: body.title,
      p_category: body.category,
      p_found_location: body.foundLocation,
      p_found_date: new Date().toLocaleDateString('de-DE'),
      p_note: body.note,
      p_image_url: body.imageUrl,
    });
  }
  return callRest('/api/admin/lost-found', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
}

export async function adminUpdateLostFound(
  token: string,
  item: LostFoundItem
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_update_lost_found', {
      p_token: token,
      p_id: item.id,
      p_title: item.title,
      p_category: item.category,
      p_found_location: item.foundLocation,
      p_found_date: item.foundDate,
      p_note: item.note || '',
      p_image_url: item.imageUrl,
    });
  }
  return callRest(`/api/admin/lost-found/${encodeURIComponent(item.id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(item),
  });
}

export async function adminToggleLostClaimed(
  token: string,
  id: string
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_toggle_lost_claimed', { p_token: token, p_id: id });
  }
  return callRest(`/api/admin/lost-found/${encodeURIComponent(id)}/toggle-claimed`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminDeleteLostFound(
  token: string,
  id: string
): Promise<{ overview: AdminOverviewPayload; publicPayload: BootstrapPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_delete_lost_found', { p_token: token, p_id: id });
  }
  return callRest(`/api/admin/lost-found/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminToggleTourStatus(
  token: string,
  id: string
): Promise<{ overview: AdminOverviewPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_toggle_tour_status', { p_token: token, p_id: id });
  }
  return callRest(`/api/admin/tour-requests/${encodeURIComponent(id)}/status`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function adminDeleteTourRequest(
  token: string,
  id: string
): Promise<{ overview: AdminOverviewPayload }> {
  if (isSupabaseMode) {
    return callRpc('mosque_admin_delete_tour_request', { p_token: token, p_id: id });
  }
  return callRest(`/api/admin/tour-requests/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string; mime: string } {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    throw new Error('Bitte ein gültiges Bildformat (PNG, JPG oder WebP) auswählen.');
  }
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const mime = `image/${rawExt === 'jpg' ? 'jpeg' : rawExt}`;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: mime }), ext, mime };
}

export async function adminUploadImage(token: string, dataUrl: string): Promise<string> {
  if (isSupabaseMode) {
    const { blob, ext, mime } = dataUrlToBlob(dataUrl);
    const { objectPath } = await callRpc<{ objectPath: string }>(
      'mosque_admin_create_upload_ticket',
      { p_token: token, p_ext: ext }
    );
    const supabase = getSupabase();
    const { error: uploadError } = await supabase.storage
      .from('mosque-media')
      .upload(objectPath, blob, { contentType: mime, upsert: false });
    if (uploadError) {
      throw new Error(uploadError.message || 'Upload in den Cloud-Speicher fehlgeschlagen.');
    }
    const { data } = supabase.storage.from('mosque-media').getPublicUrl(objectPath);
    return data.publicUrl;
  }

  const json = await callRest<{ url: string }>('/api/admin/upload-image', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ dataUrl }),
  });
  return json.url;
}
