const RAW_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');

let activityListener = null;

export function setActivityListener(listener) {
  activityListener = listener;
}

function emitActivity(entry) {
  if (typeof activityListener === 'function') {
    activityListener(entry);
  }
}

export class ApiError extends Error {
  constructor(message, { status = 0, data = null, isTimeout = false, isAborted = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.isTimeout = isTimeout;
    this.isAborted = isAborted;
  }
}

function sanitizeErrorMessage(status, data, fallback) {
  if (data && typeof data === 'object' && typeof data.message === 'string' && data.message.trim()) {
    return data.message;
  }
  if (status === 401) return 'Unauthorized — token is missing, invalid, or expired.';
  if (status === 404) return 'Requested resource was not found.';
  if (status >= 500) return 'Backend service returned a server error.';
  return fallback || 'Request failed.';
}

export async function apiRequest(
  path,
  {
    method = 'GET',
    body = undefined,
    token = '',
    credentials = 'same-origin',
    timeoutMs = 15000,
    signal = undefined,
    note = '',
  } = {}
) {
  if (!API_BASE_URL) {
    throw new ApiError('VITE_API_BASE_URL is not configured.', { status: 0 });
  }

  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const startedAt = performance.now();

  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  let timedOut = false;
  let abortedByCaller = false;

  const onCallerAbort = () => {
    abortedByCaller = true;
    controller.abort();
  };

  if (signal) {
    if (signal.aborted) {
      abortedByCaller = true;
      controller.abort();
    } else {
      signal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onCallerAbort);

    const durationMs = Math.round(performance.now() - startedAt);
    const isAborted = abortedByCaller || (err?.name === 'AbortError' && !timedOut);
    const message = isAborted
      ? 'Request cancelled.'
      : timedOut
        ? `Request timed out after ${Math.round(timeoutMs / 1000)}s.`
        : 'Network error — could not reach the API Gateway (check connection or CORS).';

    emitActivity({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      method,
      endpoint: path,
      status: 0,
      durationMs,
      ok: false,
      note: isAborted ? 'Cancelled by user' : timedOut ? 'Client timeout' : 'Network/CORS failure',
    });

    throw new ApiError(message, { status: 0, isTimeout: timedOut, isAborted });
  }

  clearTimeout(timer);
  if (signal) signal.removeEventListener('abort', onCallerAbort);

  const durationMs = Math.round(performance.now() - startedAt);
  const status = response.status;

  if (status === 204) {
    emitActivity({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      method,
      endpoint: path,
      status,
      durationMs,
      ok: true,
      note: note || '204 No Content (long-poll timeout)',
    });
    return { status, data: null, empty: true };
  }

  const rawText = await response.text();
  let parsedData = null;

  if (rawText && rawText.trim().length > 0) {
    try {
      parsedData = JSON.parse(rawText);
    } catch {
      parsedData = { rawText };
    }
  }

  if (!response.ok) {
    const errMsg = sanitizeErrorMessage(status, parsedData, `HTTP ${status}`);
    emitActivity({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      method,
      endpoint: path,
      status,
      durationMs,
      ok: false,
      note: errMsg,
    });
    throw new ApiError(errMsg, { status, data: parsedData });
  }

  emitActivity({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    method,
    endpoint: path,
    status,
    durationMs,
    ok: true,
    note: note || 'OK',
  });

  return { status, data: parsedData, empty: parsedData === null };
}
