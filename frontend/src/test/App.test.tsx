import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';

const currentRates = {
  configured: true,
  snapshot_id: 1,
  source: 'Manual',
  gold_24k_per_10g: 72000,
  silver_per_kg: 92000,
  gold_margin_per_10g: 400,
  gold_buy_spread_per_10g: 350,
  gold_sell_spread_per_10g: 150,
  gst_enabled: true,
  gst_percentage: 3,
  validity_minutes: 60,
  valid_until: new Date().toISOString(),
  last_updated_at: new Date().toISOString(),
  settings: {
    store_name: 'Sunaar Jewellery',
    display_title: 'Sunaar Jewellery Store Rate Board',
    currency_symbol: 'Rs. ',
    customer_disclaimer: 'Rates are indicative.',
  },
  gold: [
    {
      metal: 'gold',
      name: '24K',
      karat: 24,
      factor: 1,
      raw_base_rate_per_10g: 72000,
      purity_rate_per_10g: 72000,
      purity_rate_per_gram: 7200,
      market_rate_per_10g: 72000,
      market_rate_per_gram: 7200,
      buy_rate_per_10g: 71650,
      buy_rate_per_gram: 7165,
      sell_rate_per_10g: 72550,
      sell_rate_per_gram: 7255,
      gst_amount_per_10g: 2176.5,
      gst_inclusive_sell_rate_per_10g: 74726.5,
      gst_inclusive_sell_rate_per_gram: 7472.65,
    },
  ],
  silver: {
    metal: 'silver',
    raw_base_rate_per_kg: 92000,
    raw_base_rate_per_gram: 92,
    raw_base_rate_per_10g: 920,
    market_rate_per_kg: 92000,
    market_rate_per_gram: 92,
    market_rate_per_10g: 920,
    buy_rate_per_kg: 91000,
    buy_rate_per_gram: 91,
    buy_rate_per_10g: 910,
    sell_rate_per_kg: 93100,
    sell_rate_per_gram: 93.1,
    sell_rate_per_10g: 931,
    gst_amount_per_kg: 2793,
    gst_inclusive_sell_rate_per_kg: 95893,
    gst_inclusive_sell_rate_per_gram: 95.89,
    gst_inclusive_sell_rate_per_10g: 958.93,
  },
};

const historyItems = [
  {
    id: 1,
    source: 'Manual',
    gold_24k_per_10g: 72000,
    silver_per_kg: 92000,
    gold_margin_per_10g: 400,
    gold_buy_spread_per_10g: 350,
    gold_sell_spread_per_10g: 150,
    gst_enabled: true,
    gst_percentage: 3,
    valid_until: new Date().toISOString(),
    notes: 'manual note',
    created_at: new Date().toISOString(),
  },
  {
    id: 2,
    source: 'Mock API',
    gold_24k_per_10g: 72100,
    silver_per_kg: 92100,
    gold_margin_per_10g: 400,
    gold_buy_spread_per_10g: 350,
    gold_sell_spread_per_10g: 150,
    gst_enabled: true,
    gst_percentage: 3,
    valid_until: new Date().toISOString(),
    notes: 'mock movement',
    created_at: new Date().toISOString(),
  },
];

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:history') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn(() => undefined) });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/auth/login')) {
        return new Response(JSON.stringify({ access_token: 'token', token_type: 'bearer', must_change_password: true, user: { id: 1, username: 'admin', full_name: 'Admin', role: 'admin', must_change_password: true } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/auth/me')) {
        return new Response(JSON.stringify({ id: 1, username: 'admin', full_name: 'Admin', role: 'admin', must_change_password: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/rates/current') || url.includes('/api/display/current')) {
        return new Response(JSON.stringify(currentRates), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('/api/display/candles')) {
        return new Response(
          JSON.stringify({
            metal: url.includes('metal=silver') ? 'silver' : 'gold',
            unit: url.includes('metal=silver') ? 'per_kg' : 'per_10g',
            interval_seconds: 5,
            candles: [
              { time: new Date(Date.now() - 5000).toISOString(), epoch: 1, open: 72000, high: 72100, low: 71950, close: 72050, count: 2 },
              { time: new Date().toISOString(), epoch: 2, open: 72050, high: 72200, low: 72000, close: 72150, count: 2 },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/rates/history/export')) {
        return new Response('created_at,source,notes\n2026-06-23,Mock API,mock movement\n', {
          status: 200,
          headers: { 'Content-Type': 'text/csv' },
        });
      }
      if (url.includes('/api/rates/history?')) {
        const source = new URL(url).searchParams.get('source');
        const items = source ? historyItems.filter((item) => item.source === source) : historyItems;
        return new Response(JSON.stringify({ items, total: items.length, limit: 100, offset: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  vi.stubGlobal(
    'WebSocket',
    class {
      onopen: (() => void) | null = null;
      onmessage: ((event: MessageEvent) => void) | null = null;
      onclose: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        setTimeout(() => this.onopen?.(), 0);
      }
      close() {}
    },
  );
});

describe('App', () => {
  it('loads the public display page', async () => {
    render(
      <MemoryRouter initialEntries={['/display']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Sunaar Jewellery Store Rate Board/i)).toBeInTheDocument();
    expect(await screen.findByText(/24K Gold/i)).toBeInTheDocument();
  });

  it('logs in and loads the dashboard', async () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>,
    );
    await userEvent.type(await screen.findByLabelText(/username/i), 'admin');
    await userEvent.type(screen.getByLabelText(/password/i), 'admin123');
    await userEvent.click(screen.getByRole('button', { name: /login/i }));
    expect(await screen.findByText(/24K Gold \/ 10g/i)).toBeInTheDocument();
  });

  it('filters history and exports csv with the selected source', async () => {
    localStorage.setItem('bullion_token', 'token');
    render(
      <MemoryRouter initialEntries={['/admin/history']}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/manual note/i)).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText(/source/i), 'Mock API');

    expect(await screen.findByText(/mock movement/i)).toBeInTheDocument();
    expect(screen.queryByText(/manual note/i)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /csv/i }));

    await waitFor(() =>
      expect(vi.mocked(fetch)).toHaveBeenCalledWith(
        expect.stringContaining('/api/rates/history/export?source=Mock+API'),
        expect.objectContaining({ headers: { Authorization: 'Bearer token' } }),
      ),
    );
  });
});
