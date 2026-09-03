import { formatMoney } from '../lib/api';

type RateCardProps = {
  label: string;
  value?: number | null;
  caption?: string;
  currency?: string;
  tone?: 'light' | 'dark';
};

export function RateCard({ label, value, caption, currency = 'Rs. ', tone = 'light' }: RateCardProps) {
  const dark = tone === 'dark';
  return (
    <div className={`rounded-md border p-4 ${dark ? 'border-bullion-line bg-bullion-panel text-white' : 'border-slate-200 bg-white text-slate-950'}`}>
      <div className={`text-xs font-semibold uppercase tracking-normal ${dark ? 'text-bullion-gold' : 'text-slate-500'}`}>{label}</div>
      <div className="mt-2 text-2xl font-bold">{formatMoney(value, currency)}</div>
      {caption ? <div className={`mt-1 text-xs ${dark ? 'text-slate-300' : 'text-slate-500'}`}>{caption}</div> : null}
    </div>
  );
}
