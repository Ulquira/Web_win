import { API_BASE_URL } from './apiUrl';

export type TrackingOrigen = 'seguimiento' | 'app' | 'invitado';

const ORIGEN_STORAGE_KEY = 'win_tracking_origen';
const VISIT_ID_STORAGE_KEY = 'win_tracking_visit_id';
const ENTRY_PATH_STORAGE_KEY = 'win_tracking_entry_path';
const VALIDATED_GUEST_TOKEN_KEY = 'win_validated_guest_token';
const OPENED_LOG_PREFIX = 'win_link_opened_';

function safeSessionGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage restrictions in private WebViews
  }
}

export function getTrackingVisitId(): string {
  const existing = safeSessionGet(VISIT_ID_STORAGE_KEY);
  if (existing && existing.startsWith('visit_')) {
    return existing;
  }

  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  const created = `visit_${Date.now().toString(36)}_${randomPart}`;
  safeSessionSet(VISIT_ID_STORAGE_KEY, created);
  return created;
}

export function setTrackingOrigen(origen: TrackingOrigen, entryPath?: string): void {
  safeSessionSet(ORIGEN_STORAGE_KEY, origen);
  if (entryPath) {
    safeSessionSet(ENTRY_PATH_STORAGE_KEY, entryPath);
  } else if (typeof window !== 'undefined' && !safeSessionGet(ENTRY_PATH_STORAGE_KEY)) {
    safeSessionSet(ENTRY_PATH_STORAGE_KEY, window.location.pathname);
  }
}

export function getTrackingOrigen(): TrackingOrigen {
  const stored = safeSessionGet(ORIGEN_STORAGE_KEY);
  if (stored === 'seguimiento' || stored === 'app' || stored === 'invitado') {
    return stored;
  }

  if (typeof window !== 'undefined') {
    const path = window.location.pathname;
    if (path.startsWith('/miwin')) return 'app';
    if (path.startsWith('/invitado') || path.startsWith('/w/')) return 'invitado';
  }
  return 'seguimiento';
}

export function getTrackingEntryPath(): string | null {
  return (
    safeSessionGet(ENTRY_PATH_STORAGE_KEY) ||
    (typeof window !== 'undefined' ? window.location.pathname : null)
  );
}

export function markGuestValidatedToken(token: string): void {
  if (!token) return;
  safeSessionSet(VALIDATED_GUEST_TOKEN_KEY, token.trim());
  safeSessionSet(ORIGEN_STORAGE_KEY, 'invitado');
}

export function isGuestValidatedToken(token?: string | null): boolean {
  if (!token) return false;
  return safeSessionGet(VALIDATED_GUEST_TOKEN_KEY) === token.trim();
}

export function registerLinkOpen(options: {
  origen: TrackingOrigen;
  token?: string | null;
  miwinToken?: string | null;
  ruta?: string;
}): void {
  const visitId = getTrackingVisitId();
  const ruta = options.ruta || (typeof window !== 'undefined' ? window.location.pathname : '/');
  setTrackingOrigen(options.origen, ruta);

  const dedupeKey = `${OPENED_LOG_PREFIX}${options.origen}_${options.token || options.miwinToken || ruta}`;
  if (safeSessionGet(dedupeKey) === '1') {
    return;
  }
  safeSessionSet(dedupeKey, '1');

  const logToken = (options.token && options.token.trim()) || visitId;

  fetch(`${API_BASE_URL}/api/log`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({
      token: logToken,
      origen: options.origen,
      miwinToken: options.miwinToken || undefined,
      evento: 'apertura_enlace',
      detalles: {
        visit_id: visitId,
        ruta
      }
    })
  }).catch((err) => console.error('Error registering link open:', err));
}
