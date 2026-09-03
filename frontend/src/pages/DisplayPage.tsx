import { Wifi, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import CandlestickChart from '../components/CandlestickChart';
import { api, formatDateTime, formatMoney, WS_BASE } from '../lib/api';
import type { CandleResponse, CurrentRates } from '../types';

function isCurrentRates(value: unknown): value is CurrentRates {
  return Boolean(value && typeof value === 'object' && 'configured' in value && 'gold' in value && 'settings' in value);
}

export default function DisplayPage() {
  const [rates, setRates] = useState<CurrentRates | null>(null);
  const [goldCandles, setGoldCandles] = useState<CandleResponse | null>(null);
  const [silverCandles, setSilverCandles] = useState<CandleResponse | null>(null);
  const [status, setStatus] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');

  useEffect(() => {
    let cancelled = false;
    let socket: WebSocket | null = null;
    let retry: number | undefined;
    let poll: number | undefined;

    async function loadCurrent() {
      const current = await api.displayCurrent().catch(() => null);
      if (!cancelled && current) setRates(current);
    }

    async function loadCandles() {
      const [goldChart, silverChart] = await Promise.all([
        api.displayCandles('gold', 5, 72).catch(() => null),
        api.displayCandles('silver', 5, 72).catch(() => null),
      ]);
      if (cancelled) return;
      if (goldChart) setGoldCandles(goldChart);
      if (silverChart) setSilverCandles(silverChart);
    }

    function connect() {
      setStatus((old) => (old === 'live' ? 'live' : 'connecting'));
      socket = new WebSocket(`${WS_BASE}/ws/rates`);
      socket.onopen = () => setStatus('live');
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as { data?: unknown };
          if (isCurrentRates(message.data)) setRates(message.data);
        } catch {
          // Ignore malformed socket messages and keep the last known board state.
        }
      };
      socket.onclose = () => {
        if (cancelled) return;
        setStatus('reconnecting');
        retry = window.setTimeout(connect, 2500);
      };
      socket.onerror = () => socket?.close();
    }

    void loadCurrent();
    void loadCandles();
    poll = window.setInterval(() => {
      void loadCurrent();
      void loadCandles();
    }, 1000);
    connect();
    return () => {
      cancelled = true;
      if (retry) window.clearTimeout(retry);
      if (poll) window.clearInterval(poll);
      socket?.close();
    };
  }, []);

  const currency = rates?.settings.currency_symbol ?? 'Rs. ';
  const title = rates?.settings.display_title ?? 'Sunaar Jewellery Store Rate Board';
  const disclaimer =
    rates?.settings.customer_disclaimer ??
    'Rates are indicative and subject to final billing, purity, making charges, wastage, taxes, and showroom approval.';
  const gold = rates?.gold ?? [];
  const silver = rates?.silver;
  const statusLabel = status === 'live' ? 'Live' : status === 'connecting' ? 'Connecting' : 'Reconnecting';
  const StatusIcon = status === 'live' ? Wifi : WifiOff;

  const validUntil = useMemo(() => formatDateTime(rates?.valid_until), [rates?.valid_until]);

  return (
    <main className="min-h-screen bg-bullion-ink text-bullion-pale">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-bullion-line pb-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-normal text-bullion-gold">{rates?.settings.store_name ?? 'Sunaar Jewellery'}</p>
            <h1 className="mt-1 text-3xl font-black sm:text-5xl">{title}</h1>
          </div>
          <div className="inline-flex items-center gap-2 rounded-md border border-bullion-line px-3 py-2 text-sm text-slate-200">
            <StatusIcon size={18} className={status === 'live' ? 'text-emerald-400' : 'text-amber-300'} />
            {statusLabel}
          </div>
        </header>

        {!rates?.configured ? (
          <section className="grid flex-1 place-items-center text-center">
            <div>
              <h2 className="text-4xl font-bold">No rate configured</h2>
              <p className="mt-2 text-slate-300">Admin needs to publish today's showroom rate.</p>
            </div>
          </section>
        ) : (
          <section className="grid flex-1 content-center gap-6 py-6">
            <div className="grid gap-4 xl:grid-cols-2">
              <CandlestickChart
                title="24K Gold Candles"
                subtitle="5-second OHLC from live Fyers snapshots"
                candles={goldCandles?.candles ?? []}
                currency={currency}
              />
              <CandlestickChart
                title="Silver Candles"
                subtitle="5-second OHLC from live Fyers snapshots"
                candles={silverCandles?.candles ?? []}
                currency={currency}
              />
            </div>
            <div className="grid gap-4 lg:grid-cols-4">
              {gold.map((row) => (
                <article className="rounded-md border border-bullion-line bg-bullion-panel p-5" key={row.name}>
                  <div className="text-lg font-semibold text-bullion-gold">{row.name} Gold</div>
                  <div className="mt-3 text-4xl font-black sm:text-5xl">{formatMoney(row.gst_inclusive_sell_rate_per_gram, currency)}</div>
                  <div className="mt-2 text-sm text-slate-300">Sell / gram incl. GST</div>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <div className="text-slate-400">Buy / g</div>
                      <div className="font-semibold">{formatMoney(row.buy_rate_per_gram, currency)}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Sell / 10g</div>
                      <div className="font-semibold">{formatMoney(row.sell_rate_per_10g, currency)}</div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {silver ? (
              <article className="rounded-md border border-bullion-line bg-bullion-panel p-5">
                <div className="grid gap-4 md:grid-cols-4">
                  <div>
                    <div className="text-lg font-semibold text-bullion-gold">Silver</div>
                    <div className="mt-2 text-3xl font-black">{formatMoney(silver.gst_inclusive_sell_rate_per_gram, currency)}</div>
                    <div className="text-sm text-slate-300">Sell / gram incl. GST</div>
                  </div>
                  <div>
                    <div className="text-sm text-slate-400">Per kg</div>
                    <div className="mt-2 text-2xl font-bold">{formatMoney(silver.sell_rate_per_kg, currency)}</div>
                  </div>
                  <div>
                    <div className="text-sm text-slate-400">Buy / gram</div>
                    <div className="mt-2 text-2xl font-bold">{formatMoney(silver.buy_rate_per_gram, currency)}</div>
                  </div>
                  <div>
                    <div className="text-sm text-slate-400">Valid until</div>
                    <div className="mt-2 text-lg font-semibold">{validUntil}</div>
                  </div>
                </div>
              </article>
            ) : null}
          </section>
        )}
        <footer className="border-t border-bullion-line pt-4 text-center text-sm text-slate-300">
          <div>Last updated {formatDateTime(rates?.last_updated_at)} - Source {rates?.source ?? 'Manual'}</div>
          <div className="mt-1">{disclaimer}</div>
        </footer>
      </div>
    </main>
  );
}
