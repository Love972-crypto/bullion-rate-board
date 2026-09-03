import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import type { RateLock } from '../types';

const user = { id: 1, username: 'admin', full_name: 'Admin', role: 'admin', must_change_password: false };

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function rateLock(overrides: Partial<RateLock>): RateLock {
  return {
    id: 1,
    customer_name: 'Active Customer',
    customer_mobile: '5551111',
    metal: 'gold',
    purity: '22K',
    locked_rate_per_gram: 7100,
    quantity_grams: 2,
    total_estimated_value: 14200,
    valid_until: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    status: 'active',
    notes: null,
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

function rowFor(customerName: string) {
  const row = screen.getByText(customerName).closest('tr');
  if (!row) throw new Error(`Could not find row for ${customerName}`);
  return row;
}

function renderRateLocks() {
  localStorage.setItem('bullion_token', 'token');
  render(
    <MemoryRouter initialEntries={['/admin/rate-locks']}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RateLocksPage', () => {
  it('creates a lock with the backend payload shape and refreshes the list', async () => {
    const createdLock = rateLock({
      id: 10,
      customer_name: 'Created Customer',
      customer_mobile: '5552222',
      metal: 'silver',
      purity: null,
      locked_rate_per_gram: 100,
      quantity_grams: 2,
      total_estimated_value: 200,
    });
    let listCalls = 0;
    let createdPayload: Record<string, unknown> | null = null;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (url.includes('/api/auth/me')) return jsonResponse(user);
        if (url.endsWith('/api/rate-locks') && method === 'POST') {
          createdPayload = JSON.parse(String(init?.body));
          return jsonResponse(createdLock);
        }
        if (url.endsWith('/api/rate-locks')) {
          listCalls += 1;
          return jsonResponse(listCalls === 1 ? [] : [createdLock]);
        }
        return jsonResponse({});
      }),
    );

    renderRateLocks();

    expect(await screen.findByText(/No rate locks yet/i)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Customer name/i), 'Created Customer');
    await userEvent.type(screen.getByLabelText(/Mobile number/i), '5552222');
    await userEvent.selectOptions(screen.getByLabelText(/Metal/i), 'silver');
    await userEvent.clear(screen.getByLabelText(/Locked rate \/ g/i));
    await userEvent.type(screen.getByLabelText(/Locked rate \/ g/i), '100');
    await userEvent.clear(screen.getByLabelText(/Quantity grams/i));
    await userEvent.type(screen.getByLabelText(/Quantity grams/i), '2');
    await userEvent.click(screen.getByRole('button', { name: /create lock/i }));

    expect(await screen.findByText('Created Customer')).toBeInTheDocument();
    expect(createdPayload).toMatchObject({
      customer_name: 'Created Customer',
      customer_mobile: '5552222',
      metal: 'silver',
      purity: null,
      locked_rate_per_gram: 100,
      quantity_grams: 2,
      validity_minutes: 30,
    });
  });

  it('renders active, completed, cancelled, and expired locks with matching actions', async () => {
    const locks = [
      rateLock({ id: 1, customer_name: 'Active Customer', status: 'active' }),
      rateLock({ id: 2, customer_name: 'Completed Customer', status: 'completed' }),
      rateLock({ id: 3, customer_name: 'Cancelled Customer', status: 'cancelled' }),
      rateLock({
        id: 4,
        customer_name: 'Expired Customer',
        status: 'expired',
        valid_until: new Date(Date.now() - 60 * 1000).toISOString(),
      }),
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/auth/me')) return jsonResponse(user);
        if (url.endsWith('/api/rate-locks')) return jsonResponse(locks);
        return jsonResponse({});
      }),
    );

    renderRateLocks();

    expect(await screen.findByText('Active Customer')).toBeInTheDocument();

    const activeRow = within(rowFor('Active Customer'));
    expect(activeRow.getByText('Active')).toBeInTheDocument();
    expect(activeRow.getByRole('button', { name: /complete lock/i })).toBeEnabled();
    expect(activeRow.getByRole('button', { name: /cancel lock/i })).toBeEnabled();

    const completedRow = within(rowFor('Completed Customer'));
    expect(completedRow.getByText('Completed')).toBeInTheDocument();
    expect(completedRow.getByRole('button', { name: /complete lock/i })).toBeDisabled();

    const cancelledRow = within(rowFor('Cancelled Customer'));
    expect(cancelledRow.getByText('Cancelled')).toBeInTheDocument();
    expect(cancelledRow.getByRole('button', { name: /cancel lock/i })).toBeDisabled();

    const expiredRow = within(rowFor('Expired Customer'));
    expect(expiredRow.getByText('Expired')).toBeInTheDocument();
    expect(expiredRow.getByRole('button', { name: /complete lock/i })).toBeDisabled();
  });

  it('shows backend conflicts and reloads when a lock expires during completion', async () => {
    const activeLock = rateLock({ id: 1, customer_name: 'Race Customer', status: 'active' });
    const expiredLock = rateLock({
      id: 1,
      customer_name: 'Race Customer',
      status: 'expired',
      valid_until: new Date(Date.now() - 60 * 1000).toISOString(),
    });
    let listCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/api/auth/me')) return jsonResponse(user);
        if (url.endsWith('/api/rate-locks/1/complete') && init?.method === 'PUT') {
          return jsonResponse(
            { detail: 'Only active rate locks can be completed; current status is expired.' },
            409,
          );
        }
        if (url.endsWith('/api/rate-locks')) {
          listCalls += 1;
          return jsonResponse(listCalls === 1 ? [activeLock] : [expiredLock]);
        }
        return jsonResponse({});
      }),
    );

    renderRateLocks();

    expect(await screen.findByText('Race Customer')).toBeInTheDocument();
    await userEvent.click(within(rowFor('Race Customer')).getByRole('button', { name: /complete lock/i }));
    await userEvent.click(screen.getByRole('button', { name: /^complete$/i }));

    expect(await screen.findAllByText(/current status is expired/i)).not.toHaveLength(0);
    await waitFor(() => {
      const row = within(rowFor('Race Customer'));
      expect(row.getByText('Expired')).toBeInTheDocument();
      expect(row.getByRole('button', { name: /complete lock/i })).toBeDisabled();
    });
  });
});
