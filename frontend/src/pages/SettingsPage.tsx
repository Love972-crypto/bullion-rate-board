import { ExternalLink, Plus, RefreshCw, Save, Trash2, UploadCloud, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FormInput } from '../components/FormInput';
import { ErrorState, LoadingState } from '../components/StateViews';
import { Toggle } from '../components/Toggle';
import { api, formatMoney } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import type { CurrentRates, FyersPreview, FyersStatus, PurityRule, PurityRulePayload } from '../types';

const defaultSettings = {
  store_name: 'Sunaar Jewellery',
  display_title: 'Sunaar Jewellery Store Rate Board',
  currency_symbol: 'Rs. ',
  default_validity_minutes: '60',
  rate_source: 'Manual',
  mock_feed_enabled: 'false',
  mock_feed_auto_apply: 'false',
  mock_feed_interval_seconds: '30',
  fyers_feed_enabled: 'false',
  fyers_auto_apply: 'false',
  fyers_refresh_interval_seconds: '60',
  fyers_gold_symbol: '',
  fyers_silver_symbol: '',
  fyers_gold_ltp_to_10g_multiplier: '1',
  fyers_silver_ltp_to_kg_multiplier: '1',
  customer_disclaimer:
    'Rates are indicative and subject to final billing, purity, making charges, wastage, taxes, and showroom approval.',
  theme: 'dark-gold',
  gst_percentage: '3',
};

const settingKeys = Object.keys(defaultSettings) as Array<
  keyof typeof defaultSettings
>;

export default function SettingsPage() {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [rules, setRules] = useState<PurityRule[]>([]);
  const [fyersStatus, setFyersStatus] = useState<FyersStatus | null>(null);
  const [fyersPreview, setFyersPreview] = useState<FyersPreview | null>(null);
  const [appliedFyersRates, setAppliedFyersRates] = useState<CurrentRates | null>(null);
  const [fyersBusy, setFyersBusy] = useState('');
  const [newRule, setNewRule] = useState<PurityRulePayload>({
    name: '20K',
    karat: 20,
    factor: 0.833,
    is_active: true,
    sort_order: 5,
  });
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [settingsRows, purityRows, fyers] = await Promise.all([
        api.settings(token),
        api.purityRules(token),
        api.fyersStatus(token).catch(() => null),
      ]);
      setSettings(
        Object.fromEntries(settingsRows.map((row) => [row.key, row.value])),
      );
      setRules(purityRows);
      setFyersStatus(fyers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load settings');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [token]);

  async function saveSettings() {
    if (!token) return;
    try {
      setError('');
      const payload = Object.fromEntries(
        settingKeys.map((key) => [key, settings[key] ?? defaultSettings[key]]),
      );
      setSettings(await api.updateSettings(token, payload));
      setFyersStatus(await api.fyersStatus(token).catch(() => fyersStatus));
      showToast('Settings saved', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Settings update failed');
    }
  }

  async function saveRule(rule: PurityRule) {
    if (!token) return;
    try {
      setError('');
      await api.updatePurityRule(token, rule.id, rule);
      showToast('Purity rule saved', 'success');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purity update failed');
    }
  }

  async function createRule() {
    if (!token) return;
    try {
      setError('');
      await api.createPurityRule(token, newRule);
      setNewRule({
        name: '20K',
        karat: 20,
        factor: 0.833,
        is_active: true,
        sort_order: 5,
      });
      showToast('Purity rule added', 'success');
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not add purity rule',
      );
    }
  }

  async function deleteRule() {
    if (!token || deleteId === null) return;
    try {
      setError('');
      await api.deletePurityRule(token, deleteId);
      showToast('Purity rule deleted', 'success');
      setDeleteId(null);
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not delete purity rule',
      );
    }
  }

  async function refreshFyersStatus() {
    if (!token) return;
    setFyersBusy('status');
    setError('');
    try {
      setFyersStatus(await api.fyersStatus(token));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Fyers status');
    } finally {
      setFyersBusy('');
    }
  }

  async function openFyersLogin() {
    if (!token) return;
    setFyersBusy('auth');
    setError('');
    try {
      const response = await api.fyersAuthUrl(token);
      window.open(response.auth_url, '_blank', 'noopener,noreferrer');
      showToast('Fyers login opened', 'info');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create Fyers login URL');
    } finally {
      setFyersBusy('');
    }
  }

  async function previewFyers() {
    if (!token) return;
    setFyersBusy('preview');
    setError('');
    setAppliedFyersRates(null);
    try {
      const response = await api.fyersPreview(token);
      setFyersPreview(response);
      showToast('Fyers feed preview loaded', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fyers preview failed');
    } finally {
      setFyersBusy('');
    }
  }

  async function applyFyers() {
    if (!token) return;
    setFyersBusy('apply');
    setError('');
    try {
      const response = await api.fyersApply(token);
      setAppliedFyersRates(response);
      setFyersPreview(null);
      showToast('Fyers rates applied and broadcast', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fyers apply failed');
    } finally {
      setFyersBusy('');
    }
  }

  async function clearFyersToken() {
    if (!token) return;
    setFyersBusy('clear');
    setError('');
    try {
      await api.fyersClearToken(token);
      setFyersPreview(null);
      setAppliedFyersRates(null);
      setFyersStatus(await api.fyersStatus(token));
      showToast('Fyers token cleared', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear Fyers token');
    } finally {
      setFyersBusy('');
    }
  }

  if (loading) return <LoadingState label="Loading settings" />;

  const settingValue = (key: keyof typeof defaultSettings) =>
    settings[key] ?? defaultSettings[key];
  const fyersRates = fyersPreview?.calculated ?? appliedFyersRates;
  const fyersCurrency = fyersRates?.settings.currency_symbol ?? settingValue('currency_symbol');
  const fyersReady = Boolean(fyersStatus?.configured && fyersStatus?.authenticated);

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,520px)_1fr]">
      <section className="grid content-start gap-4">
        <div className="rounded-md border border-slate-200 bg-white p-4">
          <div className="grid gap-3">
            <FormInput
              label="Store name"
              value={settingValue('store_name')}
              onChange={(v) =>
                setSettings((old) => ({ ...old, store_name: v }))
              }
            />
            <FormInput
              label="Display title"
              value={settingValue('display_title')}
              onChange={(v) =>
                setSettings((old) => ({ ...old, display_title: v }))
              }
            />
            <FormInput
              label="Currency symbol"
              value={settingValue('currency_symbol')}
              onChange={(v) =>
                setSettings((old) => ({ ...old, currency_symbol: v }))
              }
            />
            <FormInput
              label="Default validity minutes"
              type="number"
              min={1}
              value={settingValue('default_validity_minutes')}
              onChange={(v) =>
                setSettings((old) => ({ ...old, default_validity_minutes: v }))
              }
            />
            <FormInput
              label="Rate source"
              value={settingValue('rate_source')}
              onChange={(v) =>
                setSettings((old) => ({ ...old, rate_source: v }))
              }
            />
            <FormInput
              label="GST percentage"
              type="number"
              min={0}
              step={0.01}
              value={settingValue('gst_percentage')}
              onChange={(v) =>
                setSettings((old) => ({ ...old, gst_percentage: v }))
              }
            />
            <FormInput
              label="Mock feed interval seconds"
              type="number"
              min={5}
              value={settingValue('mock_feed_interval_seconds')}
              onChange={(v) =>
                setSettings((old) => ({
                  ...old,
                  mock_feed_interval_seconds: v,
                }))
              }
            />
            <Toggle
              label="Mock feed enabled"
              checked={settings.mock_feed_enabled === 'true'}
              onChange={(checked) =>
                setSettings((old) => ({
                  ...old,
                  mock_feed_enabled: checked ? 'true' : 'false',
                }))
              }
            />
            <Toggle
              label="Mock feed auto apply"
              checked={settings.mock_feed_auto_apply === 'true'}
              onChange={(checked) =>
                setSettings((old) => ({
                  ...old,
                  mock_feed_auto_apply: checked ? 'true' : 'false',
                }))
              }
            />
            <label className="grid gap-1.5 text-sm font-medium text-slate-700">
              <span>Customer disclaimer</span>
              <textarea
                className="min-h-24 rounded-md border border-slate-300 px-3 py-2"
                value={settingValue('customer_disclaimer')}
                onChange={(event) =>
                  setSettings((old) => ({
                    ...old,
                    customer_disclaimer: event.target.value,
                  }))
                }
              />
            </label>
            <FormInput
              label="Theme"
              value={settingValue('theme')}
              onChange={(v) => setSettings((old) => ({ ...old, theme: v }))}
            />
            {error ? <ErrorState label={error} /> : null}
            <button
              className="inline-flex w-fit items-center gap-2 rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white"
              onClick={saveSettings}
            >
              <Save size={16} />
              Save Settings
            </button>
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-950">Fyers Feed</h2>
              <p className="text-sm text-slate-500">Read-only quote source for preview or admin-approved apply.</p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className={`rounded-full border px-2.5 py-1 ${fyersStatus?.configured ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>
                {fyersStatus?.configured ? 'Env ready' : 'Env missing'}
              </span>
              <span className={`rounded-full border px-2.5 py-1 ${fyersStatus?.authenticated ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-600'}`}>
                {fyersStatus?.authenticated ? 'Token saved' : 'Token needed'}
              </span>
            </div>
          </div>
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Toggle
                label="Fyers feed enabled"
                checked={settingValue('fyers_feed_enabled') === 'true'}
                onChange={(checked) =>
                  setSettings((old) => ({
                    ...old,
                    fyers_feed_enabled: checked ? 'true' : 'false',
                  }))
                }
              />
              <Toggle
                label="Fyers auto apply"
                checked={settingValue('fyers_auto_apply') === 'true'}
                onChange={(checked) =>
                  setSettings((old) => ({
                    ...old,
                    fyers_auto_apply: checked ? 'true' : 'false',
                  }))
                }
              />
            </div>
            <FormInput
              label="Fyers gold symbol"
              value={settingValue('fyers_gold_symbol')}
              placeholder="MCX:GOLD..."
              onChange={(v) => setSettings((old) => ({ ...old, fyers_gold_symbol: v }))}
            />
            <FormInput
              label="Fyers silver symbol"
              value={settingValue('fyers_silver_symbol')}
              placeholder="MCX:SILVER..."
              onChange={(v) => setSettings((old) => ({ ...old, fyers_silver_symbol: v }))}
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <FormInput
                label="Refresh seconds"
                type="number"
                min={1}
                value={settingValue('fyers_refresh_interval_seconds')}
                onChange={(v) => setSettings((old) => ({ ...old, fyers_refresh_interval_seconds: v }))}
              />
              <FormInput
                label="Gold LTP to 10g multiplier"
                type="number"
                min={0.000001}
                step={0.000001}
                value={settingValue('fyers_gold_ltp_to_10g_multiplier')}
                onChange={(v) => setSettings((old) => ({ ...old, fyers_gold_ltp_to_10g_multiplier: v }))}
              />
              <FormInput
                label="Silver LTP to kg multiplier"
                type="number"
                min={0.000001}
                step={0.000001}
                value={settingValue('fyers_silver_ltp_to_kg_multiplier')}
                onChange={(v) => setSettings((old) => ({ ...old, fyers_silver_ltp_to_kg_multiplier: v }))}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm" onClick={() => void refreshFyersStatus()}>
                <RefreshCw size={16} />
                {fyersBusy === 'status' ? 'Checking' : 'Status'}
              </button>
              <button className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm disabled:opacity-60" disabled={fyersBusy === 'auth'} onClick={() => void openFyersLogin()}>
                <ExternalLink size={16} />
                {fyersBusy === 'auth' ? 'Opening' : 'Open Login'}
              </button>
              <button className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm disabled:opacity-60" disabled={!fyersReady || fyersBusy === 'preview'} onClick={() => void previewFyers()}>
                <RefreshCw size={16} />
                {fyersBusy === 'preview' ? 'Previewing' : 'Preview Feed'}
              </button>
              <button className="inline-flex items-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={!fyersReady || fyersBusy === 'apply'} onClick={() => void applyFyers()}>
                <UploadCloud size={16} />
                {fyersBusy === 'apply' ? 'Applying' : 'Apply Feed'}
              </button>
              <button className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm text-red-700 disabled:opacity-60" disabled={!fyersStatus?.authenticated || fyersBusy === 'clear'} onClick={() => void clearFyersToken()}>
                <X size={16} />
                Clear Token
              </button>
            </div>
            {fyersStatus?.redirect_uri ? (
              <div className="rounded-md bg-slate-50 p-3 text-xs text-slate-600">
                Redirect URI: {fyersStatus.redirect_uri}
              </div>
            ) : null}
            {fyersRates ? (
              <div className="grid gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                <div className="font-semibold text-slate-950">{fyersPreview ? 'Preview result' : 'Last applied result'}</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>Gold 24K / 10g: {formatMoney(fyersRates.gold_24k_per_10g, fyersCurrency)}</div>
                  <div>Silver / kg: {formatMoney(fyersRates.silver_per_kg, fyersCurrency)}</div>
                </div>
                {fyersPreview ? (
                  <div className="text-xs text-slate-500">
                    Quotes: {fyersPreview.feed.quotes.map((quote) => `${quote.symbol} ${quote.ltp}`).join(', ')}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </section>
      <section className="grid content-start gap-4">
        <div className="rounded-md border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-base font-semibold text-slate-950">
            Purity Rules
          </h2>
          <div className="grid gap-3">
            {rules.map((rule, index) => (
              <div
                className="grid gap-2 rounded-md border border-slate-200 p-3 md:grid-cols-[1fr_90px_110px_80px_80px_auto]"
                key={rule.id}
              >
                <FormInput
                  label="Name"
                  value={rule.name}
                  onChange={(v) =>
                    setRules((old) =>
                      old.map((row, i) =>
                        i === index ? { ...row, name: v } : row,
                      ),
                    )
                  }
                />
                <FormInput
                  label="Karat"
                  type="number"
                  min={1}
                  value={rule.karat}
                  onChange={(v) =>
                    setRules((old) =>
                      old.map((row, i) =>
                        i === index ? { ...row, karat: Number(v) } : row,
                      ),
                    )
                  }
                />
                <FormInput
                  label="Factor"
                  type="number"
                  min={0.001}
                  step={0.001}
                  value={rule.factor}
                  onChange={(v) =>
                    setRules((old) =>
                      old.map((row, i) =>
                        i === index ? { ...row, factor: Number(v) } : row,
                      ),
                    )
                  }
                />
                <FormInput
                  label="Order"
                  type="number"
                  value={rule.sort_order}
                  onChange={(v) =>
                    setRules((old) =>
                      old.map((row, i) =>
                        i === index ? { ...row, sort_order: Number(v) } : row,
                      ),
                    )
                  }
                />
                <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                  <span>Active</span>
                  <input
                    className="h-10 w-5 accent-bullion-gold"
                    type="checkbox"
                    checked={rule.is_active}
                    onChange={(event) =>
                      setRules((old) =>
                        old.map((row, i) =>
                          i === index
                            ? { ...row, is_active: event.target.checked }
                            : row,
                        ),
                      )
                    }
                  />
                </label>
                <div className="flex items-end gap-2">
                  <button
                    className="rounded-md border border-slate-300 p-2"
                    onClick={() => void saveRule(rule)}
                    title="Save purity rule"
                  >
                    <Save size={16} />
                  </button>
                  <button
                    className="rounded-md border border-slate-300 p-2 text-red-600"
                    onClick={() => setDeleteId(rule.id)}
                    title="Delete purity rule"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
            <div className="grid gap-2 rounded-md border border-dashed border-slate-300 p-3 md:grid-cols-[1fr_90px_110px_80px_80px_auto]">
              <FormInput
                label="Name"
                value={newRule.name}
                onChange={(v) => setNewRule((old) => ({ ...old, name: v }))}
              />
              <FormInput
                label="Karat"
                type="number"
                min={1}
                value={newRule.karat}
                onChange={(v) =>
                  setNewRule((old) => ({ ...old, karat: Number(v) }))
                }
              />
              <FormInput
                label="Factor"
                type="number"
                min={0.001}
                step={0.001}
                value={newRule.factor}
                onChange={(v) =>
                  setNewRule((old) => ({ ...old, factor: Number(v) }))
                }
              />
              <FormInput
                label="Order"
                type="number"
                value={newRule.sort_order}
                onChange={(v) =>
                  setNewRule((old) => ({ ...old, sort_order: Number(v) }))
                }
              />
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                <span>Active</span>
                <input
                  className="h-10 w-5 accent-bullion-gold"
                  type="checkbox"
                  checked={newRule.is_active}
                  onChange={(event) =>
                    setNewRule((old) => ({
                      ...old,
                      is_active: event.target.checked,
                    }))
                  }
                />
              </label>
              <button
                className="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-slate-950 px-3 text-sm font-semibold text-white"
                onClick={createRule}
              >
                <Plus size={16} />
                Add
              </button>
            </div>
          </div>
        </div>
      </section>
      <ConfirmDialog
        open={deleteId !== null}
        title="Delete purity rule"
        message="This removes the rule from future calculations."
        confirmLabel="Delete"
        onConfirm={() => void deleteRule()}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
