import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { api, formatDateTime } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { AuditLogPage } from '../types';

const PAGE_SIZE = 50;

const auditActions = [
  { value: '', label: 'All actions' },
  { value: 'rate_update', label: 'Rate updates' },
  { value: 'settings_update', label: 'Settings updates' },
  { value: 'purity_rule_create', label: 'Purity creates' },
  { value: 'purity_rule_update', label: 'Purity updates' },
  { value: 'purity_rule_delete', label: 'Purity deletes' },
  { value: 'booking_created', label: 'Bookings created' },
  { value: 'booking_cancelled', label: 'Bookings cancelled' },
  { value: 'booking_completed', label: 'Bookings completed' },
  { value: 'booking_expired', label: 'Bookings expired' },
  { value: 'export_history', label: 'History exports' },
  { value: 'fyers_feed_apply', label: 'Fyers applies' },
  { value: 'login', label: 'Logins' },
  { value: 'failed_login', label: 'Failed logins' },
  { value: 'logout', label: 'Logouts' },
  { value: 'password_changed', label: 'Password changes' },
];

function formatAuditValue(value: unknown) {
  if (value === null || value === undefined) return '-';
  return JSON.stringify(value, null, 2);
}

export default function AuditPage() {
  const { token } = useAuth();
  const [page, setPage] = useState<AuditLogPage | null>(null);
  const [action, setAction] = useState('');
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      setPage(
        await api.auditLogs(token, PAGE_SIZE, offset, action || undefined),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load audit logs',
      );
    } finally {
      setLoading(false);
    }
  }, [action, offset, token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingState label="Loading audit logs" />;
  if (error) return <ErrorState label={error} />;

  const logs = page?.items ?? [];
  const total = page?.total ?? 0;
  const currentStart = total === 0 ? 0 : offset + 1;
  const currentEnd = Math.min(offset + logs.length, total);
  const canGoBack = offset > 0;
  const canGoForward = offset + PAGE_SIZE < total;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white p-3">
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          <span>Action</span>
          <select
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-bullion-gold focus:ring-2 focus:ring-bullion-gold/20"
            value={action}
            onChange={(event) => {
              setAction(event.target.value);
              setOffset(0);
            }}
          >
            {auditActions.map((item) => (
              <option key={item.value || 'all'} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-500">
            {currentStart}-{currentEnd} of {total}
          </span>
          <button
            className="rounded-md border border-slate-300 p-2 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!canGoBack}
            onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}
            title="Previous page"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            className="rounded-md border border-slate-300 p-2 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!canGoForward}
            onClick={() => setOffset((value) => value + PAGE_SIZE)}
            title="Next page"
          >
            <ChevronRight size={16} />
          </button>
          <button
            className="rounded-md border border-slate-300 p-2"
            onClick={() => void load()}
            title="Refresh audit logs"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {logs.length === 0 ? (
        <EmptyState label="No audit logs found" />
      ) : (
        <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-normal text-slate-500">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">IP</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-950">
                    {log.action}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {log.entity_type}
                    {log.entity_id ? ` #${log.entity_id}` : ''}
                  </td>
                  <td className="px-4 py-3">{log.user_id ?? '-'}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {log.ip_address ?? '-'}
                  </td>
                  <td className="min-w-[280px] max-w-xl px-4 py-3 text-xs text-slate-500">
                    <details>
                      <summary className="cursor-pointer font-medium text-slate-700">
                        View details
                      </summary>
                      <div className="mt-2 grid gap-2 rounded-md bg-slate-50 p-3">
                        <div>
                          <div className="mb-1 font-semibold uppercase tracking-normal text-slate-500">
                            Old
                          </div>
                          <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-white p-2">
                            {formatAuditValue(log.old_value)}
                          </pre>
                        </div>
                        <div>
                          <div className="mb-1 font-semibold uppercase tracking-normal text-slate-500">
                            New
                          </div>
                          <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-white p-2">
                            {formatAuditValue(log.new_value)}
                          </pre>
                        </div>
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
