import { Check, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FormInput } from '../components/FormInput';
import { ErrorState, LoadingState } from '../components/StateViews';
import { api, formatDateTime, formatMoney } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import type { RateLock, RateLockStatus } from '../types';

type LockAction = 'cancel' | 'complete';

const statusLabels: Record<RateLockStatus, string> = {
  active: 'Active',
  expired: 'Expired',
  cancelled: 'Cancelled',
  completed: 'Completed',
};

const statusClasses: Record<RateLockStatus, string> = {
  active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  expired: 'border-amber-200 bg-amber-50 text-amber-700',
  cancelled: 'border-slate-200 bg-slate-100 text-slate-600',
  completed: 'border-sky-200 bg-sky-50 text-sky-700',
};

const actionPastTense: Record<LockAction, string> = {
  cancel: 'cancelled',
  complete: 'completed',
};

function getVisibleStatus(lock: RateLock, now: number): RateLockStatus {
  if (lock.status === 'active' && new Date(lock.valid_until).getTime() <= now) return 'expired';
  return lock.status;
}

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

export default function RateLocksPage() {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [locks, setLocks] = useState<RateLock[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [confirm, setConfirm] = useState<{ id: number; action: LockAction } | null>(null);
  const [form, setForm] = useState({
    customer_name: '',
    customer_mobile: '',
    metal: 'gold' as 'gold' | 'silver',
    purity: '22K',
    locked_rate_per_gram: 0,
    quantity_grams: 1,
    validity_minutes: 30,
    notes: '',
  });

  async function load(options: { quiet?: boolean } = {}) {
    if (!token) return;
    if (!options.quiet) setLoading(true);
    setError('');
    try {
      setLocks(await api.locks(token));
    } catch (err) {
      setError(errorMessage(err, 'Could not load locks'));
    } finally {
      if (!options.quiet) setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [token]);

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(intervalId);
  }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!token) return;
    setError('');
    try {
      await api.createLock(token, { ...form, purity: form.metal === 'gold' ? form.purity : null });
      showToast('Rate lock created', 'success');
      setForm((old) => ({ ...old, customer_name: '', customer_mobile: '', notes: '' }));
      await load({ quiet: true });
    } catch (err) {
      const message = errorMessage(err, 'Could not create lock');
      setError(message);
      showToast(message, 'error');
    }
  }

  async function runConfirmed() {
    if (!token || !confirm || updating) return;
    const { id, action } = confirm;
    setUpdating(true);
    setError('');
    try {
      const updatedLock =
        action === 'cancel' ? await api.cancelLock(token, id) : await api.completeLock(token, id);
      setLocks((current) => current.map((lock) => (lock.id === id ? updatedLock : lock)));
      setConfirm(null);
      showToast(`Rate lock ${actionPastTense[action]}`, 'success');
      await load({ quiet: true });
    } catch (err) {
      const message = errorMessage(err, `Could not ${action} lock`);
      setConfirm(null);
      await load({ quiet: true }).catch(() => undefined);
      setError(message);
      showToast(message, 'error');
    } finally {
      setUpdating(false);
    }
  }

  if (loading) return <LoadingState label="Loading locks" />;

  const confirmedLock = confirm ? locks.find((lock) => lock.id === confirm.id) : null;
  const confirmLabel = confirm?.action === 'complete' ? 'Complete' : 'Cancel lock';

  return (
    <div className="grid gap-4">
      {error ? <ErrorState label={error} /> : null}
      <div className="grid gap-5 xl:grid-cols-[420px_1fr]">
      <form className="grid content-start gap-3 rounded-md border border-slate-200 bg-white p-4" onSubmit={create}>
        <FormInput label="Customer name" value={form.customer_name} onChange={(v) => setForm((old) => ({ ...old, customer_name: v }))} required />
        <FormInput label="Mobile number" value={form.customer_mobile} onChange={(v) => setForm((old) => ({ ...old, customer_mobile: v }))} required />
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          <span>Metal</span>
          <select className="h-10 rounded-md border border-slate-300 bg-white px-3" value={form.metal} onChange={(event) => setForm((old) => ({ ...old, metal: event.target.value as 'gold' | 'silver' }))}>
            <option value="gold">Gold</option>
            <option value="silver">Silver</option>
          </select>
        </label>
        {form.metal === 'gold' ? <FormInput label="Purity" value={form.purity} onChange={(v) => setForm((old) => ({ ...old, purity: v }))} /> : null}
        <FormInput label="Locked rate / g" type="number" min={1} step={0.01} value={form.locked_rate_per_gram} onChange={(v) => setForm((old) => ({ ...old, locked_rate_per_gram: Number(v) }))} required />
        <FormInput label="Quantity grams" type="number" min={0.01} step={0.01} value={form.quantity_grams} onChange={(v) => setForm((old) => ({ ...old, quantity_grams: Number(v) }))} required />
        <FormInput label="Validity minutes" type="number" min={1} step={1} value={form.validity_minutes} onChange={(v) => setForm((old) => ({ ...old, validity_minutes: Number(v) }))} required />
        <FormInput label="Notes" value={form.notes} onChange={(v) => setForm((old) => ({ ...old, notes: v }))} />
        <button className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white">
          <ShieldCheck size={16} />
          Create Lock
        </button>
      </form>
      <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
        {locks.length === 0 ? (
          <div className="p-6 text-sm text-slate-600">No rate locks yet.</div>
        ) : (
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-normal text-slate-500">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Metal</th>
                <th className="px-4 py-3">Rate</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Valid Until</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {locks.map((lock) => {
                const visibleStatus = getVisibleStatus(lock, now);
                const canUpdate = visibleStatus === 'active' && !updating;
                return (
                  <tr key={lock.id} className={visibleStatus === 'active' ? undefined : 'bg-slate-50/50'}>
                    <td className="px-4 py-3">{lock.customer_name}<div className="text-xs text-slate-500">{lock.customer_mobile}</div></td>
                    <td className="px-4 py-3 capitalize">{lock.metal} {lock.purity ?? ''}</td>
                    <td className="px-4 py-3">{formatMoney(lock.locked_rate_per_gram)}</td>
                    <td className="px-4 py-3">{lock.quantity_grams}g</td>
                    <td className="px-4 py-3">{formatMoney(lock.total_estimated_value)}</td>
                    <td className="px-4 py-3">{formatDateTime(lock.valid_until)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${statusClasses[visibleStatus]}`}>
                        {statusLabels[visibleStatus]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className="rounded-md border border-slate-300 p-2 text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                          disabled={!canUpdate}
                          aria-label={`Complete lock for ${lock.customer_name}`}
                          title="Complete lock"
                          onClick={() => setConfirm({ id: lock.id, action: 'complete' })}
                        >
                          <Check size={16} />
                        </button>
                        <button
                          type="button"
                          className="rounded-md border border-slate-300 p-2 text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                          disabled={!canUpdate}
                          aria-label={`Cancel lock for ${lock.customer_name}`}
                          title="Cancel lock"
                          onClick={() => setConfirm({ id: lock.id, action: 'cancel' })}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.action === 'complete' ? 'Complete lock' : 'Cancel lock'}
        message={
          confirmedLock
            ? `${confirmLabel} for ${confirmedLock.customer_name}?`
            : 'Confirm the selected status change.'
        }
        confirmLabel={updating ? 'Updating...' : confirmLabel}
        onConfirm={() => void runConfirmed()}
        onCancel={() => setConfirm(null)}
      />
      </div>
    </div>
  );
}
