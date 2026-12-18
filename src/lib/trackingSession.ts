import { API_BASE_URL } from './apiUrl';

export type TrackingOrigen = 'seguimiento' | 'app' | 'invitado';

export interface TrackingDeviceMetadata {
  idDispositivo: string | null;
  sistemaOperativo: string | null;
  modelo: string | null;
  idSesion: string | null;
}

const ORIGEN_STORAGE_KEY = 'win_tracking_origen';
const VISIT_ID_STORAGE_KEY = 'win_tracking_visit_id';
const ENTRY_PATH_STORAGE_KEY = 'win_tracking_entry_path';
const VALIDATED_GUEST_TOKEN_KEY = 'win_validated_guest_token';
const OPENED_LOG_PREFIX = 'win_link_opened_';

const DEVICE_ID_STORAGE_KEY = 'win_device_id';
const DEVICE_OS_STORAGE_KEY = 'win_device_os';
const DEVICE_MODEL_STORAGE_KEY = 'win_device_model';
const SESSION_ID_STORAGE_KEY = 'win_app_session_id';

const DEVICE_ID_PARAM_KEYS = ['id_dispositivo', 'device_id', 'deviceId', 'idDispositivo'];
const DEVICE_OS_PARAM_KEYS = ['sistema_operativo', 'so', 'os', 'sistemaOperativo'];
const DEVICE_MODEL_PARAM_KEYS = ['modelo', 'model', 'device_model', 'deviceModel'];
const SESSION_ID_PARAM_KEYS = ['id_sesion', 'idSesion', 'session_id', 'sessionId'];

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

function cleanDeviceValue(raw: unknown, maxLen = 120): string | null {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : null;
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

export function captureDeviceMetadataFromEnvironment(): TrackingDeviceMetadata {
  if (typeof window === 'undefined') {
    return { idDispositivo: null, sistemaOperativo: null, modelo: null, idSesion: null };
  }

  try {
    const url = new URL(window.location.href);
    let mutatedUrl = false;

    const pickFromSearch = (keys: string[], maxLen = 120): string | null => {
      for (const k of keys) {
        const val = cleanDeviceValue(url.searchParams.get(k), maxLen);
        if (val) return val;
      }
      return null;
    };

    const urlDevId = pickFromSearch(DEVICE_ID_PARAM_KEYS, 120);
    const urlOs = pickFromSearch(DEVICE_OS_PARAM_KEYS, 100);
    const urlModel = pickFromSearch(DEVICE_MODEL_PARAM_KEYS, 120);
    const urlSessionId = pickFromSearch(SESSION_ID_PARAM_KEYS, 120);

    for (const k of [
      ...DEVICE_ID_PARAM_KEYS,
      ...DEVICE_OS_PARAM_KEYS,
      ...DEVICE_MODEL_PARAM_KEYS,
      ...SESSION_ID_PARAM_KEYS
    ]) {
      if (url.searchParams.has(k)) {
        url.searchParams.delete(k);
        mutatedUrl = true;
      }
    }

    if (urlDevId) safeSessionSet(DEVICE_ID_STORAGE_KEY, urlDevId);
    if (urlOs) safeSessionSet(DEVICE_OS_STORAGE_KEY, urlOs);
    if (urlModel) safeSessionSet(DEVICE_MODEL_STORAGE_KEY, urlModel);
    if (urlSessionId) safeSessionSet(SESSION_ID_STORAGE_KEY, urlSessionId);

    // Optional JS bridge fallback if injected by native mobile WebView
    const bridge = (window as any).WinAppDevice || (window as any).__WIN_DEVICE__;
    if (bridge && typeof bridge === 'object') {
      const bridgeId = cleanDeviceValue(
        bridge.id_dispositivo ?? bridge.device_id ?? bridge.deviceId,
        120
      );
      const bridgeOs = cleanDeviceValue(
        bridge.sistema_operativo ?? bridge.so ?? bridge.os,
        100
      );
      const bridgeModel = cleanDeviceValue(bridge.modelo ?? bridge.model, 120);
      const bridgeSession = cleanDeviceValue(
        bridge.id_sesion ?? bridge.idSesion ?? bridge.session_id ?? bridge.sessionId,
        120
      );
      if (bridgeId && !safeSessionGet(DEVICE_ID_STORAGE_KEY)) {
        safeSessionSet(DEVICE_ID_STORAGE_KEY, bridgeId);
      }
      if (bridgeOs && !safeSessionGet(DEVICE_OS_STORAGE_KEY)) {
        safeSessionSet(DEVICE_OS_STORAGE_KEY, bridgeOs);
      }
      if (bridgeModel && !safeSessionGet(DEVICE_MODEL_STORAGE_KEY)) {
        safeSessionSet(DEVICE_MODEL_STORAGE_KEY, bridgeModel);
      }
      if (bridgeSession && !safeSessionGet(SESSION_ID_STORAGE_KEY)) {
        safeSessionSet(SESSION_ID_STORAGE_KEY, bridgeSession);
      }
    }

    if (mutatedUrl && typeof window.history?.replaceState === 'function') {
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  } catch {
    // Ignore malformed URL or restricted history access
  }

  return getTrackingDeviceMetadata();
}

export function getTrackingDeviceMetadata(): TrackingDeviceMetadata {
  const appSessionId = cleanDeviceValue(safeSessionGet(SESSION_ID_STORAGE_KEY), 120);
  return {
    idDispositivo: cleanDeviceValue(safeSessionGet(DEVICE_ID_STORAGE_KEY), 120),
    sistemaOperativo: cleanDeviceValue(safeSessionGet(DEVICE_OS_STORAGE_KEY), 100),
    modelo: cleanDeviceValue(safeSessionGet(DEVICE_MODEL_STORAGE_KEY), 120),
    idSesion: appSessionId || getTrackingVisitId()
  };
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
  const deviceMeta = captureDeviceMetadataFromEnvironment();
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
      dispositivo: deviceMeta,
      detalles: {
        visit_id: visitId,
        id_sesion: deviceMeta.idSesion,
        ruta
      }
    })
  }).catch((err) => console.error('Error registering link open:', err));
}
