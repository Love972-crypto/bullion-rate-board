import { KeyRound, RefreshCw } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { FormInput } from '../components/FormInput';
import { MetalRateTable } from '../components/MetalRateTable';
import { RateCard } from '../components/RateCard';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { api, formatDateTime, formatMoney } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import type { CurrentRates } from '../types';

export default function DashboardPage() {
  const { token, user } = useAuth();
  const [rates, setRates] = useState<CurrentRates | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      setRates(await api.currentRates(token));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load rates');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [token]);

  if (loading) return <LoadingState label="Loading dashboard" />;
  if (error) return <ErrorState label={error} />;
  if (!rates?.configured) {
    return (
      <div className="grid gap-4">
        {user?.must_change_password ? <PasswordWarning /> : null}
        <EmptyState label="No showroom rate has been configured yet." />
        <Link className="w-fit rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white" to="/admin/rates">
          Add Rate
        </Link>
      </div>
    );
  }

  const currency = rates.settings.currency_symbol ?? 'Rs. ';
  const gold22 = rates.gold.find((row) => row.name === '22K');
  const gold18 = rates.gold.find((row) => row.name === '18K');
  const source = rates.source ?? 'Manual';

  return (
    <div className="grid gap-5">
      {user?.must_change_password ? <PasswordWarning /> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-slate-500">
          Last updated {formatDateTime(rates.last_updated_at)} - Valid until {formatDateTime(rates.valid_until)} - Source {source}
        </div>
        <button className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" onClick={load}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <RateCard label="24K Gold / 10g" value={rates.gold_24k_per_10g} currency={currency} />
        <RateCard label="22K Sell / g" value={gold22?.sell_rate_per_gram} currency={currency} />
        <RateCard label="18K Sell / g" value={gold18?.sell_rate_per_gram} currency={currency} />
        <RateCard label="Silver / kg" value={rates.silver_per_kg} currency={currency} />
      </div>
      <div className="grid gap-3 rounded-md border border-slate-200 bg-white p-4">
        <div className="grid gap-2 text-sm text-slate-600 md:grid-cols-4">
          <div>Gold premium: {formatMoney(rates.gold_premium_per_10g, currency)} / 10g</div>
          <div>Gold margin: {formatMoney(rates.gold_margin_per_10g, currency)} / 10g</div>
          <div>Gold buy/sell spread: {formatMoney(rates.gold_buy_spread_per_10g, currency)} / {formatMoney(rates.gold_sell_spread_per_10g, currency)}</div>
          <div>GST: {rates.gst_enabled ? `${rates.gst_percentage}%` : 'Disabled'}</div>
        </div>
        <div className="grid gap-2 text-sm text-slate-600 md:grid-cols-3">
          <div>Silver premium: {formatMoney(rates.silver_premium_per_kg, currency)} / kg</div>
          <div>Silver margin: {formatMoney(rates.silver_margin_per_kg, currency)} / kg</div>
          <div>Silver buy/sell spread: {formatMoney(rates.silver_buy_spread_per_kg, currency)} / {formatMoney(rates.silver_sell_spread_per_kg, currency)}</div>
        </div>
      </div>
      <MetalRateTable gold={rates.gold} silver={rates.silver} currency={currency} />
    </div>
  );
}

function PasswordWarning() {
  const { token, user, setUser } = useAuth();
  const { showToast } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !user) return;
    setError('');
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }
    if (newPassword.length < 8) {
      setError('Use at least 8 characters');
      return;
    }
    setSaving(true);
    try {
      await api.changePassword(token, currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setUser({ ...user, must_change_password: false });
      showToast('Password updated', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="grid gap-3 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950" onSubmit={submit}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-semibold">Default admin password is still active</div>
          <div className="text-amber-800">Change it before daily showroom use.</div>
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-md bg-amber-950 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
          disabled={saving}
          type="submit"
        >
          <KeyRound size={16} />
          {saving ? 'Saving' : 'Update Password'}
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <FormInput label="Current Password" value={currentPassword} onChange={setCurrentPassword} type="password" required />
        <FormInput label="New Password" value={newPassword} onChange={setNewPassword} type="password" required />
        <FormInput label="Confirm Password" value={confirmPassword} onChange={setConfirmPassword} type="password" required />
      </div>
      {error ? <div className="rounded-md bg-red-50 px-3 py-2 text-red-700">{error}</div> : null}
    </form>
  );
}
