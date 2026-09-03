import { Download, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, formatDateTime, formatMoney } from '../lib/api';
import { useAuth } from '../lib/auth';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import type { HistoryItem, RateSource } from '../types';

const sourceOptions: Array<{ label: string; value: RateSource | '' }> = [
  { label: 'All sources', value: '' },
  { label: 'Manual', value: 'Manual' },
  { label: 'Mock API', value: 'Mock API' },
  { label: 'Fyers', value: 'Fyers' },
  { label: 'Imported', value: 'Imported' },
];

export default function HistoryPage() {
  const { token } = useAuth();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [source, setSource] = useState<RateSource | ''>('');
  const [error, setError] = useState('');
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const response = await api.history(token, { source });
      setItems(response.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load history');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [token, source]);

  async function downloadCsv() {
    if (!token) return;
    setExporting(true);
    setExportError('');
    try {
      const blob = await api.exportHistory(token, { source });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = source ? `rate-history-${source.toLowerCase().replace(/\s+/g, '-')}.csv` : 'rate-history.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Could not export history');
    } finally {
      setExporting(false);
    }
  }

  if (loading) return <LoadingState label="Loading history" />;
  if (error) return <ErrorState label={error} />;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          <span>Source</span>
          <select
            className="h-10 min-w-44 rounded-md border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-bullion-gold focus:ring-2 focus:ring-bullion-gold/20"
            value={source}
            onChange={(event) => setSource(event.target.value as RateSource | '')}
          >
            {sourceOptions.map((option) => (
              <option key={option.label} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <button className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" onClick={load}>
            <RefreshCw size={16} />
            Refresh
          </button>
          <button
            className="inline-flex items-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
            disabled={exporting}
            onClick={downloadCsv}
          >
            <Download size={16} />
            {exporting ? 'Exporting' : 'CSV'}
          </button>
        </div>
      </div>
      {exportError ? <ErrorState label={exportError} /> : null}
      {items.length === 0 ? (
        <EmptyState label="No history entries match this filter." />
      ) : (
        <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-normal text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Gold 24K</th>
                <th className="px-4 py-3">Silver</th>
                <th className="px-4 py-3">Margin</th>
                <th className="px-4 py-3">Spread</th>
                <th className="px-4 py-3">GST</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3">{formatDateTime(item.created_at)}</td>
                  <td className="px-4 py-3">{item.source}</td>
                  <td className="px-4 py-3">{formatMoney(item.gold_24k_per_10g)}</td>
                  <td className="px-4 py-3">{formatMoney(item.silver_per_kg)}</td>
                  <td className="px-4 py-3">{formatMoney(item.gold_margin_per_10g)}</td>
                  <td className="px-4 py-3">{formatMoney(item.gold_buy_spread_per_10g)} / {formatMoney(item.gold_sell_spread_per_10g)}</td>
                  <td className="px-4 py-3">{item.gst_enabled ? `${item.gst_percentage}%` : 'Off'}</td>
                  <td className="px-4 py-3">{item.notes ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
