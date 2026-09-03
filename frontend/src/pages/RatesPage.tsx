import { Calculator, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FormInput } from '../components/FormInput';
import { MetalRateTable } from '../components/MetalRateTable';
import { RateCard } from '../components/RateCard';
import { EmptyState, ErrorState } from '../components/StateViews';
import { Toggle } from '../components/Toggle';
import { api, formatDateTime, formatMoney } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import type { CurrentRates, RateForm } from '../types';

const initialForm: RateForm = {
  gold_24k_per_10g: 72000,
  silver_per_kg: 92000,
  gold_premium_per_10g: 0,
  gold_margin_per_10g: 0,
  gold_buy_spread_per_10g: 0,
  gold_sell_spread_per_10g: 0,
  silver_premium_per_kg: 0,
  silver_margin_per_kg: 0,
  silver_buy_spread_per_kg: 0,
  silver_sell_spread_per_kg: 0,
  gst_enabled: true,
  gst_percentage: 3,
  validity_minutes: 60,
  notes: '',
  source: 'Manual',
};

type NumberRule = {
  key: keyof RateForm;
  label: string;
  positive?: boolean;
  max?: number;
  integer?: boolean;
};

const numberRules: NumberRule[] = [
  { key: 'gold_24k_per_10g', label: 'Gold 24K / 10g', positive: true },
  { key: 'silver_per_kg', label: 'Silver / kg', positive: true },
  { key: 'gold_premium_per_10g', label: 'Gold premium / 10g' },
  { key: 'gold_margin_per_10g', label: 'Gold margin / 10g' },
  { key: 'gold_buy_spread_per_10g', label: 'Gold buy spread / 10g' },
  { key: 'gold_sell_spread_per_10g', label: 'Gold sell spread / 10g' },
  { key: 'silver_premium_per_kg', label: 'Silver premium / kg' },
  { key: 'silver_margin_per_kg', label: 'Silver margin / kg' },
  { key: 'silver_buy_spread_per_kg', label: 'Silver buy spread / kg' },
  { key: 'silver_sell_spread_per_kg', label: 'Silver sell spread / kg' },
  { key: 'gst_percentage', label: 'GST percentage', max: 28 },
  { key: 'validity_minutes', label: 'Validity minutes', positive: true, max: 10080, integer: true },
];

function validateForm(next: RateForm) {
  for (const rule of numberRules) {
    const value = next[rule.key];
    if (typeof value !== 'number' || !Number.isFinite(value)) return `${rule.label} must be a valid number.`;
    if (rule.positive ? value <= 0 : value < 0) return `${rule.label} must be ${rule.positive ? 'greater than 0' : '0 or more'}.`;
    if (typeof rule.max === 'number' && value > rule.max) return `${rule.label} must be ${rule.max} or less.`;
    if (rule.integer && !Number.isInteger(value)) return `${rule.label} must be a whole number.`;
  }
  if (next.notes.length > 1000) return 'Notes must be 1000 characters or fewer.';
  return '';
}

export default function RatesPage() {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState<RateForm>(initialForm);
  const [preview, setPreview] = useState<CurrentRates | null>(null);
  const [error, setError] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      if (!token) return;
      const current = await api.currentRates(token).catch(() => null);
      if (current?.configured) {
        setForm((old) => ({
          ...old,
          gold_24k_per_10g: current.gold_24k_per_10g ?? old.gold_24k_per_10g,
          silver_per_kg: current.silver_per_kg ?? old.silver_per_kg,
          gold_premium_per_10g: current.gold_premium_per_10g ?? 0,
          gold_margin_per_10g: current.gold_margin_per_10g ?? 0,
          gold_buy_spread_per_10g: current.gold_buy_spread_per_10g ?? 0,
          gold_sell_spread_per_10g: current.gold_sell_spread_per_10g ?? 0,
          silver_premium_per_kg: current.silver_premium_per_kg ?? 0,
          silver_margin_per_kg: current.silver_margin_per_kg ?? 0,
          silver_buy_spread_per_kg: current.silver_buy_spread_per_kg ?? 0,
          silver_sell_spread_per_kg: current.silver_sell_spread_per_kg ?? 0,
          gst_enabled: current.gst_enabled ?? true,
          gst_percentage: current.gst_percentage ?? 3,
          validity_minutes: current.validity_minutes ?? 60,
          notes: current.notes ?? '',
          source: 'Manual',
        }));
        setPreview(current);
      }
    }
    void load();
  }, [token]);

  function setNumber(key: keyof RateForm, value: string) {
    setForm((old) => ({ ...old, [key]: Number(value) }));
  }

  async function refreshPreview(next = form) {
    if (!token) return;
    const validationError = validateForm(next);
    if (validationError) {
      setError(validationError);
      return;
    }
    setPreviewing(true);
    setError('');
    try {
      setPreview(await api.previewRates(token, next));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setPreviewing(false);
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!token) return;
    const validationError = validateForm(form);
    if (validationError) {
      setError(validationError);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const result = await api.updateRates(token, form);
      setPreview(result);
      showToast('Rate updated and broadcast', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rate update failed');
    } finally {
      setSaving(false);
    }
  }

  const currency = preview?.settings.currency_symbol ?? 'Rs. ';
  const gold22 = preview?.gold.find((row) => row.name === '22K');
  const gold18 = preview?.gold.find((row) => row.name === '18K');

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,560px)_1fr]">
      <form className="grid gap-4 rounded-md border border-slate-200 bg-white p-4" onSubmit={save}>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormInput label="Gold 24K / 10g" type="number" min={1} step={0.01} value={form.gold_24k_per_10g} onChange={(v) => setNumber('gold_24k_per_10g', v)} required />
          <FormInput label="Silver / kg" type="number" min={1} step={0.01} value={form.silver_per_kg} onChange={(v) => setNumber('silver_per_kg', v)} required />
          <FormInput label="Gold premium / 10g" type="number" min={0} step={0.01} value={form.gold_premium_per_10g} onChange={(v) => setNumber('gold_premium_per_10g', v)} />
          <FormInput label="Gold margin / 10g" type="number" min={0} step={0.01} value={form.gold_margin_per_10g} onChange={(v) => setNumber('gold_margin_per_10g', v)} />
          <FormInput label="Gold buy spread / 10g" type="number" min={0} step={0.01} value={form.gold_buy_spread_per_10g} onChange={(v) => setNumber('gold_buy_spread_per_10g', v)} />
          <FormInput label="Gold sell spread / 10g" type="number" min={0} step={0.01} value={form.gold_sell_spread_per_10g} onChange={(v) => setNumber('gold_sell_spread_per_10g', v)} />
          <FormInput label="Silver premium / kg" type="number" min={0} step={0.01} value={form.silver_premium_per_kg} onChange={(v) => setNumber('silver_premium_per_kg', v)} />
          <FormInput label="Silver margin / kg" type="number" min={0} step={0.01} value={form.silver_margin_per_kg} onChange={(v) => setNumber('silver_margin_per_kg', v)} />
          <FormInput label="Silver buy spread / kg" type="number" min={0} step={0.01} value={form.silver_buy_spread_per_kg} onChange={(v) => setNumber('silver_buy_spread_per_kg', v)} />
          <FormInput label="Silver sell spread / kg" type="number" min={0} step={0.01} value={form.silver_sell_spread_per_kg} onChange={(v) => setNumber('silver_sell_spread_per_kg', v)} />
          <FormInput label="GST percentage" type="number" min={0} max={28} step={0.01} value={form.gst_percentage} onChange={(v) => setNumber('gst_percentage', v)} />
          <FormInput label="Validity minutes" type="number" min={1} max={10080} step={1} value={form.validity_minutes} onChange={(v) => setNumber('validity_minutes', v)} />
        </div>
        <Toggle label="GST enabled" checked={form.gst_enabled} onChange={(checked) => setForm((old) => ({ ...old, gst_enabled: checked }))} />
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          <span>Notes</span>
          <textarea className="min-h-24 rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-bullion-gold focus:ring-2 focus:ring-bullion-gold/20" maxLength={1000} value={form.notes} onChange={(event) => setForm((old) => ({ ...old, notes: event.target.value }))} />
        </label>
        {error ? <ErrorState label={error} /> : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-60"
            onClick={() => void refreshPreview()}
            disabled={previewing || saving}
          >
            <Calculator size={16} />
            {previewing ? 'Previewing' : 'Preview'}
          </button>
          <button className="inline-flex items-center gap-2 rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={saving}>
            <Save size={16} />
            {saving ? 'Saving' : 'Save Rate'}
          </button>
        </div>
      </form>
      <div className="grid content-start gap-4">
        {preview ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-950">Calculated rates</h2>
                <p className="text-sm text-slate-500">Valid until {formatDateTime(preview.valid_until)}</p>
              </div>
              <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700">
                {preview.gst_enabled ? `${preview.gst_percentage}% GST` : 'GST disabled'}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <RateCard label="24K Gold / 10g" value={preview.gold_24k_per_10g} currency={currency} />
              <RateCard label="22K Sell / g" value={gold22?.sell_rate_per_gram} currency={currency} />
              <RateCard label="18K GST Sell / g" value={gold18?.gst_inclusive_sell_rate_per_gram} currency={currency} />
              <RateCard label="Silver GST Sell / kg" value={preview.silver?.gst_inclusive_sell_rate_per_kg} currency={currency} />
            </div>
            <div className="grid gap-2 rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-600 md:grid-cols-2">
              <div>Gold premium/margin: {formatMoney(preview.gold_premium_per_10g, currency)} / {formatMoney(preview.gold_margin_per_10g, currency)}</div>
              <div>Gold buy/sell spread: {formatMoney(preview.gold_buy_spread_per_10g, currency)} / {formatMoney(preview.gold_sell_spread_per_10g, currency)}</div>
              <div>Silver premium/margin: {formatMoney(preview.silver_premium_per_kg, currency)} / {formatMoney(preview.silver_margin_per_kg, currency)}</div>
              <div>Silver buy/sell spread: {formatMoney(preview.silver_buy_spread_per_kg, currency)} / {formatMoney(preview.silver_sell_spread_per_kg, currency)}</div>
            </div>
            <MetalRateTable gold={preview.gold} silver={preview.silver} currency={currency} />
          </>
        ) : (
          <EmptyState label="Create a preview to see calculated rates." />
        )}
      </div>
    </div>
  );
}
