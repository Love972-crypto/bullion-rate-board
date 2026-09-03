import type {
  AuditLogPage,
  CandleResponse,
  CurrentRates,
  FyersPreview,
  FyersStatus,
  HistoryItem,
  PurityRule,
  PurityRulePayload,
  RateForm,
  RateLock,
  RateSource,
  User,
} from '../types';

export const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';
export const WS_BASE = API_BASE.replace(/^http/, 'ws');
export const AUTH_TOKEN_KEY = 'bullion_token';
export const AUTH_EXPIRED_EVENT = 'bullion-auth-expired';

type LoginResponse = {
  access_token: string;
  token_type: string;
  must_change_password: boolean;
  user: User;
};

export type HistoryFilters = {
  source?: RateSource | '';
};

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function formatApiDetail(detail: unknown, fallback: string) {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (item && typeof item === 'object' && 'msg' in item && typeof item.msg === 'string') return item.msg;
        return JSON.stringify(item);
      })
      .join('; ');
  }
  if (detail && typeof detail === 'object') return JSON.stringify(detail);
  return fallback;
}

async function request<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!response.ok) {
    let message = response.statusText;
    try {
      const data = await response.json();
      message = formatApiDetail((data as { detail?: unknown }).detail, message);
    } catch {
      // Keep status text.
    }
    if (response.status === 401 && token && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    throw new ApiError(response.status, String(message));
  }
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) return response.json() as Promise<T>;
  return response.text() as Promise<T>;
}

function historyQuery(filters: HistoryFilters = {}, limit = 100, offset = 0) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (filters.source) params.set('source', filters.source);
  return params.toString();
}

export const api = {
  login: (username: string, password: string) =>
    request<LoginResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  me: (token: string) => request<User>('/api/auth/me', {}, token),
  logout: (token: string) => request<{ message: string }>('/api/auth/logout', { method: 'POST' }, token),
  changePassword: (token: string, current_password: string, new_password: string) =>
    request<{ message: string }>(
      '/api/auth/change-password',
      { method: 'POST', body: JSON.stringify({ current_password, new_password }) },
      token,
    ),
  displayCurrent: () => request<CurrentRates>('/api/display/current'),
  displayCandles: (metal: 'gold' | 'silver', intervalSeconds = 5, limit = 72) =>
    request<CandleResponse>(`/api/display/candles?metal=${metal}&interval_seconds=${intervalSeconds}&limit=${limit}`),
  currentRates: (token: string) => request<CurrentRates>('/api/rates/current', {}, token),
  previewRates: (token: string, payload: RateForm) =>
    request<CurrentRates>('/api/rates/calculate-preview', { method: 'POST', body: JSON.stringify(payload) }, token),
  updateRates: (token: string, payload: RateForm) =>
    request<CurrentRates>('/api/rates/update', { method: 'POST', body: JSON.stringify(payload) }, token),
  history: (token: string, filters: HistoryFilters = {}) =>
    request<{ items: HistoryItem[]; total: number; limit: number; offset: number }>(
      `/api/rates/history?${historyQuery(filters)}`,
      {},
      token,
    ),
  exportHistory: async (token: string, filters: HistoryFilters = {}) => {
    const params = new URLSearchParams();
    if (filters.source) params.set('source', filters.source);
    const query = params.toString();
    const response = await fetch(`${API_BASE}/api/rates/history/export${query ? `?${query}` : ''}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      let message = response.statusText;
      try {
        const data = await response.json();
        message = formatApiDetail(data.detail, message);
      } catch {
        // Keep status text.
      }
      if (response.status === 401 && typeof window !== 'undefined') {
        window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
      }
      throw new ApiError(response.status, String(message));
    }
    return response.blob();
  },
  settings: (token: string) => request<Array<{ key: string; value: string }>>('/api/settings', {}, token),
  updateSettings: (token: string, settings: Record<string, string>) =>
    request<Record<string, string>>('/api/settings', { method: 'PUT', body: JSON.stringify({ settings }) }, token),
  fyersStatus: (token: string) => request<FyersStatus>('/api/integrations/fyers/status', {}, token),
  fyersAuthUrl: (token: string) => request<{ auth_url: string }>('/api/integrations/fyers/auth-url', {}, token),
  fyersPreview: (token: string) =>
    request<FyersPreview>('/api/integrations/fyers/preview', { method: 'POST' }, token),
  fyersApply: (token: string) =>
    request<CurrentRates>('/api/integrations/fyers/apply', { method: 'POST' }, token),
  fyersClearToken: (token: string) =>
    request<void>('/api/integrations/fyers/token', { method: 'DELETE' }, token),
  purityRules: (token: string) =>
    request<PurityRule[]>('/api/purity-rules', {}, token),
  updatePurityRule: (token: string, id: number, payload: PurityRulePayload) =>
    request<PurityRule>(`/api/purity-rules/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, token),
  createPurityRule: (token: string, payload: PurityRulePayload) =>
    request<PurityRule>(`/api/purity-rules`, { method: 'POST', body: JSON.stringify(payload) }, token),
  deletePurityRule: (token: string, id: number) =>
    request<void>(`/api/purity-rules/${id}`, { method: 'DELETE' }, token),
  locks: (token: string) => request<RateLock[]>('/api/rate-locks', {}, token),
  createLock: (
    token: string,
    payload: {
      customer_name: string;
      customer_mobile: string;
      metal: 'gold' | 'silver';
      purity: string | null;
      locked_rate_per_gram: number;
      quantity_grams: number;
      validity_minutes: number;
      notes: string;
    },
  ) => request<RateLock>('/api/rate-locks', { method: 'POST', body: JSON.stringify(payload) }, token),
  cancelLock: (token: string, id: number) =>
    request<RateLock>(`/api/rate-locks/${id}/cancel`, { method: 'PUT' }, token),
  completeLock: (token: string, id: number) =>
    request<RateLock>(`/api/rate-locks/${id}/complete`, { method: 'PUT' }, token),
  auditLogs: (token: string, limit = 100, offset = 0, action?: string) => {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (action) params.set('action', action);
    return request<AuditLogPage>(`/api/audit-logs?${params.toString()}`, {}, token);
  },
};

export const formatMoney = (value?: number | null, currency = 'Rs. ') =>
  typeof value === 'number'
    ? `${currency}${value.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`
    : '-';

export const formatDateTime = (value?: string | null) =>
  value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '-';
