export type User = {
  id: number;
  username: string;
  full_name: string | null;
  role: string;
  must_change_password: boolean;
};

export type GoldRate = {
  metal: 'gold';
  name: string;
  karat: number;
  factor: number;
  raw_base_rate_per_10g: number;
  purity_rate_per_10g: number;
  purity_rate_per_gram: number;
  market_rate_per_10g: number;
  market_rate_per_gram: number;
  buy_rate_per_10g: number;
  buy_rate_per_gram: number;
  sell_rate_per_10g: number;
  sell_rate_per_gram: number;
  gst_amount_per_10g: number;
  gst_inclusive_sell_rate_per_10g: number;
  gst_inclusive_sell_rate_per_gram: number;
};

export type SilverRate = {
  metal: 'silver';
  raw_base_rate_per_kg: number;
  raw_base_rate_per_gram: number;
  raw_base_rate_per_10g: number;
  market_rate_per_kg: number;
  market_rate_per_gram: number;
  market_rate_per_10g: number;
  buy_rate_per_kg: number;
  buy_rate_per_gram: number;
  buy_rate_per_10g: number;
  sell_rate_per_kg: number;
  sell_rate_per_gram: number;
  sell_rate_per_10g: number;
  gst_amount_per_kg: number;
  gst_inclusive_sell_rate_per_kg: number;
  gst_inclusive_sell_rate_per_gram: number;
  gst_inclusive_sell_rate_per_10g: number;
};

export type CurrentRates = {
  configured: boolean;
  message?: string;
  snapshot_id?: number;
  source?: string;
  gold_24k_per_10g?: number;
  silver_per_kg?: number;
  gold_premium_per_10g?: number;
  gold_margin_per_10g?: number;
  gold_buy_spread_per_10g?: number;
  gold_sell_spread_per_10g?: number;
  silver_premium_per_kg?: number;
  silver_margin_per_kg?: number;
  silver_buy_spread_per_kg?: number;
  silver_sell_spread_per_kg?: number;
  gst_enabled?: boolean;
  gst_percentage?: number;
  validity_minutes?: number;
  valid_until?: string;
  last_updated_at?: string;
  notes?: string | null;
  settings: Record<string, string>;
  gold: GoldRate[];
  silver: SilverRate | null;
};

export type CandlePoint = {
  time: string;
  epoch: number;
  open: number;
  high: number;
  low: number;
  close: number;
  count: number;
};

export type CandleResponse = {
  metal: 'gold' | 'silver';
  unit: 'per_10g' | 'per_kg';
  interval_seconds: number;
  candles: CandlePoint[];
};

export type RateSource = 'Manual' | 'Mock API' | 'Imported' | 'Fyers';

export type RateForm = {
  gold_24k_per_10g: number;
  silver_per_kg: number;
  gold_premium_per_10g: number;
  gold_margin_per_10g: number;
  gold_buy_spread_per_10g: number;
  gold_sell_spread_per_10g: number;
  silver_premium_per_kg: number;
  silver_margin_per_kg: number;
  silver_buy_spread_per_kg: number;
  silver_sell_spread_per_kg: number;
  gst_enabled: boolean;
  gst_percentage: number;
  validity_minutes: number;
  notes: string;
  source: RateSource;
};

export type HistoryItem = {
  id: number;
  source: string;
  gold_24k_per_10g: number;
  silver_per_kg: number;
  gold_margin_per_10g: number;
  gold_buy_spread_per_10g: number;
  gold_sell_spread_per_10g: number;
  gst_enabled: boolean;
  gst_percentage: number;
  valid_until: string;
  notes: string | null;
  created_at: string;
};

export type RateLockStatus = 'active' | 'expired' | 'cancelled' | 'completed';

export type RateLock = {
  id: number;
  customer_name: string;
  customer_mobile: string;
  metal: 'gold' | 'silver';
  purity: string | null;
  locked_rate_per_gram: number;
  quantity_grams: number;
  total_estimated_value: number;
  valid_until: string;
  status: RateLockStatus;
  notes: string | null;
  created_at: string;
};

export type PurityRule = {
  id: number;
  name: string;
  karat: number;
  factor: number;
  is_active: boolean;
  sort_order: number;
};

export type PurityRulePayload = Omit<PurityRule, 'id'>;

export type AuditLog = {
  id: number;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_value: unknown;
  new_value: unknown;
  user_id: number | null;
  ip_address: string | null;
  created_at: string;
};

export type AuditLogPage = {
  items: AuditLog[];
  total: number;
  limit: number;
  offset: number;
};

export type FyersStatus = {
  enabled: boolean;
  auto_apply: boolean;
  configured: boolean;
  authenticated: boolean;
  client_id_present: boolean;
  redirect_uri: string;
  gold_symbol: string;
  silver_symbol: string;
  refresh_interval_seconds: number;
};

export type FyersPreview = {
  status: string;
  feed: {
    raw: unknown;
    quotes: Array<{ symbol: string; ltp: number; raw: unknown }>;
  };
  suggested_snapshot: HistoryItem;
  calculated: CurrentRates;
};
