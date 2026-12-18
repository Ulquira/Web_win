import crypto from 'crypto';

export const LINK_EXPIRATION_SECONDS = 72 * 60 * 60; // 72 horas

export function generateSecureFourDigitPin(): string {
  return crypto.randomInt(1000, 10000).toString();
}

export function safeTimingEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Exposes pin_token to the client ONLY when the technician is on the way ('en_camino'),
 * where rescheduling is disabled and the customer must show the validation code on arrival.
 * Keeps pin_token hidden during reprogrammable states ('programada', 'asignado') to enforce server-side OTP verification.
 */
export function shouldExposePinToClient(statusFront?: string | null): boolean {
  return statusFront === 'en_camino';
}

export function isPrefixedTicketCode(token?: string | null): boolean {
  return /^[A-Za-z]{2,10}-\d+$/.test(String(token || '').trim());
}

export const DEFAULT_GUEST_APP_ROUTE_PATH = '/w/r7k4m9x2q5';

export interface GuestDeviceMetadata {
  idDispositivo: string | null;
  sistemaOperativo: string | null;
  modelo: string | null;
  idSesion: string | null;
}

function sanitizeDeviceText(raw: unknown, maxLen: number): string | null {
  if (raw === null || raw === undefined || typeof raw === 'object') return null;
  const cleaned = String(raw).replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : null;
}

export function extractGuestDeviceMetadata(
  source?: Record<string, any> | null,
  headers?: Record<string, any> | null
): GuestDeviceMetadata {
  const src = source && typeof source === 'object' ? source : {};
  const hdr = headers && typeof headers === 'object' ? headers : {};

  const idDispositivo =
    sanitizeDeviceText(
      src.idDispositivo ?? src.id_dispositivo ?? src.deviceId ?? src.device_id ?? hdr['x-device-id'],
      120
    ) || null;

  const sistemaOperativo =
    sanitizeDeviceText(
      src.sistemaOperativo ??
        src.sistema_operativo ??
        src.so ??
        src.os ??
        hdr['x-device-os'],
      100
    ) || null;

  const modelo =
    sanitizeDeviceText(
      src.modelo ?? src.model ?? src.deviceModel ?? src.device_model ?? hdr['x-device-model'],
      120
    ) || null;

  const idSesion =
    sanitizeDeviceText(
      src.idSesion ??
        src.id_sesion ??
        src.sessionId ??
        src.session_id ??
        hdr['x-session-id'],
      120
    ) || null;

  return { idDispositivo, sistemaOperativo, modelo, idSesion };
}

export function appendDeviceQueryParams(
  targetUrl: string,
  deviceSource?: Record<string, any> | null,
  deviceHeaders?: Record<string, any> | null
): string {
  if (
    (!deviceSource || typeof deviceSource !== 'object') &&
    (!deviceHeaders || typeof deviceHeaders !== 'object')
  ) {
    return targetUrl;
  }

  const device = extractGuestDeviceMetadata(deviceSource, deviceHeaders);
  const params = new URLSearchParams();
  if (device.idDispositivo) params.set('id_dispositivo', device.idDispositivo);
  if (device.sistemaOperativo) params.set('so', device.sistemaOperativo);
  if (device.modelo) params.set('modelo', device.modelo);
  if (device.idSesion) params.set('id_sesion', device.idSesion);

  const qs = params.toString();
  if (!qs) return targetUrl;
  return `${targetUrl}${targetUrl.includes('?') ? '&' : '?'}${qs}`;
}

export function buildGuestAppLinkPayload(
  publicAppUrl?: string | null,
  guestRoutePath?: string | null,
  enabledFlag?: string | null,
  deviceSource?: Record<string, any> | null,
  deviceHeaders?: Record<string, any> | null
) {
  const baseUrl = String(publicAppUrl || 'https://enruta.win.pe')
    .trim()
    .replace(/\/+$/, '');
  const rawPath = String(guestRoutePath || DEFAULT_GUEST_APP_ROUTE_PATH).trim();
  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const enabled = String(enabledFlag ?? 'true').trim().toLowerCase() !== 'false';

  const fullLink = enabled
    ? appendDeviceQueryParams(`${baseUrl}${normalizedPath}`, deviceSource, deviceHeaders)
    : null;

  return {
    success: true,
    enabled,
    modo: 'invitado' as const,
    link: fullLink
  };
}

export function normalizeClientIp(rawIp?: string | null): string {
  const trimmed = String(rawIp || '').trim();
  if (!trimmed) return '';

  const bracketedIpv6 = trimmed.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracketedIpv6) {
    return bracketedIpv6[1].replace(/^::ffff:/i, '');
  }

  const withoutMappedPrefix = trimmed.replace(/^::ffff:/i, '');
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(withoutMappedPrefix)) {
    return withoutMappedPrefix.replace(/:\d+$/, '');
  }

  return withoutMappedPrefix;
}

const CLOSED_ESTADOS = [
  'ANULADA',
  'REGESTION',
  'CANCELADA',
  'REVISIÓN',
  'REVISION',
  'AUSENTE',
  'CANCELADO',
  'DULPLICADO',
  'INASISTENCIA',
  'PEXT',
  'REPROGRAMA'
];

export function isOrderExpired(segundosDesdeSoli: any): boolean {
  return (
    segundosDesdeSoli !== null &&
    segundosDesdeSoli !== undefined &&
    Number(segundosDesdeSoli) > LINK_EXPIRATION_SECONDS
  );
}

export function mapEstadoToStatusFront(estadoRaw?: string | null): string {
  const estadoDB = (estadoRaw || '').toUpperCase().trim();
  if (estadoDB === 'PENDIENTE') return 'programada';
  if (estadoDB === 'AGENDADA' || estadoDB === 'PROGRAMADO') return 'asignado';
  if (estadoDB === 'EN CAMINO') return 'en_camino';
  if (estadoDB === 'INICIADA' || estadoDB === 'EN PROCESO') return 'en_proceso';
  if (estadoDB === 'FINALIZADA' || estadoDB === 'FINALIZADO') return 'finalizada';
  if (CLOSED_ESTADOS.includes(estadoDB)) return 'cerrada';
  return 'programada';
}

export function parseCoordinates(raw?: string | null): [number, number] | null {
  if (!raw) return null;
  try {
    const str = String(raw).replace(/\s/g, '');
    const match = str.match(/(-?\d+\.\d+)(-?\d+\.\d+)/);
    if (match) return [parseFloat(match[1]), parseFloat(match[2])];
    const parts = str.split(',');
    if (parts.length === 2) {
      const lat = parseFloat(parts[0]);
      const lng = parseFloat(parts[1]);
      if (!isNaN(lat) && !isNaN(lng)) return [lat, lng];
    }
  } catch {
    return null;
  }
  return null;
}

export function isFotoAprobadaFlag(flag: any): boolean {
  return Boolean(
    flag === 1 ||
    flag === '1' ||
    flag === true ||
    String(flag || '').trim().toLowerCase() === 'yes' ||
    String(flag || '').trim().toLowerCase() === 'true'
  );
}

export function parseValidImage(imgCandidate?: string | null): string | null {
  if (!imgCandidate) return null;
  const clean = String(imgCandidate).trim();
  if (clean.startsWith('data:image/')) return clean;
  if (clean.startsWith('http://') || clean.startsWith('https://')) return clean;
  if (clean.startsWith('/9j/') || clean.startsWith('iVBORw0KGgo')) return `data:image/jpeg;base64,${clean}`;
  return null;
}

export function maskDni(dni?: string | null): string | null {
  if (!dni) return null;
  const clean = String(dni).trim();
  if (clean.length <= 4) return clean;
  return '****' + clean.slice(4);
}

export function classifyOrderType(op: {
  tipo_servicio?: string | null;
  producto?: string | null;
  tipo_trabajo?: string | null;
  codisegui?: any;
  codiseguiclien?: any;
}): { isPostventa: boolean; isTicket: boolean } {
  const tipoServicioUpper = (op.tipo_servicio || '').toUpperCase().trim();
  const productoUpper = (op.producto || '').toUpperCase().trim();
  const tipoTrabajoUpper = (op.tipo_trabajo || '').toUpperCase().trim();
  const codiSeguiUpper = String(op.codisegui || '').toUpperCase().trim();
  const codiSeguiClienUpper = String(op.codiseguiclien || '').toUpperCase().trim();

  const isPostventa = tipoServicioUpper === 'POSTVENTA' || productoUpper.includes('POSTVENTA');
  const isTicket =
    tipoServicioUpper === 'AVERIAS' ||
    tipoServicioUpper.includes('POST') ||
    productoUpper.includes('AVERIA') ||
    productoUpper.includes('POST') ||
    productoUpper === 'MOTOWIN' ||
    /^[A-Z]/.test(codiSeguiUpper) ||
    /^[A-Z]/.test(codiSeguiClienUpper) ||
    (tipoTrabajoUpper !== '' && tipoTrabajoUpper !== 'INSTALACION' && !tipoTrabajoUpper.includes('INSTALA'));

  return { isPostventa, isTicket };
}

export function buildMiWinVisitasPayload(activeList: any[]) {
  const casesMap = new Map<string, any>();
  for (const item of activeList) {
    const caseKey = item.codisegui || item.codiseguiclien || `ord_${item.idoperacion}`;
    if (!casesMap.has(caseKey)) {
      casesMap.set(caseKey, item);
    }
  }

  const uniqueCases = Array.from(casesMap.values());
  const clienteNombre = activeList[0].nom_cliente || 'Cliente';

  const visitas = uniqueCases.map((op: any) => {
    const tipoServicioUpper = (op.tipo_servicio || '').toUpperCase().trim();
    const productoUpper = (op.producto || '').toUpperCase().trim();
    const isTicket = tipoServicioUpper === 'AVERIAS' || productoUpper.includes('AVERIA') || productoUpper === 'MOTOWIN';
    const statusFront = mapEstadoToStatusFront(op.Estado);

    let titulo = isTicket ? 'Avería' : 'Instalación';
    if (productoUpper.includes('MOTO')) titulo = 'Avería Motowin';
    else if (productoUpper.includes('PLANTA EXTERNA')) titulo = 'Avería Planta Externa';

    const ticketLabel = op.codisegui ? `Ticket: ${op.codisegui}` : (isTicket ? `Ticket: ${op.idoperacion}` : 'Instalación');

    return {
      idoperacion: op.idoperacion,
      token: op.token,
      pin_token: shouldExposePinToClient(statusFront) ? (op.Pin_token || null) : null,
      tipo: isTicket ? 'ticket' : 'instalacion',
      titulo,
      ticketLabel,
      codisegui: op.codisegui || null,
      producto: op.producto || (isTicket ? 'Visita Técnica' : 'Instalación Fibra'),
      campana: op.campana || null,
      direccion: op.direccion || 'Dirección registrada',
      estado: statusFront,
      estado_raw: op.Estado,
      fecha: op.fecha_programacion,
      tramo: op.tramo
    };
  });

  return {
    success: true,
    count: visitas.length,
    cliente_nombre: clienteNombre,
    visitas
  };
}
