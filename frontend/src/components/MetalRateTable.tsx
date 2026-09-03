import type { GoldRate, SilverRate } from '../types';
import { formatMoney } from '../lib/api';

type MetalRateTableProps = {
  gold: GoldRate[];
  silver: SilverRate | null;
  currency: string;
};

export function MetalRateTable({ gold, silver, currency }: MetalRateTableProps) {
  return (
    <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-normal text-slate-500">
          <tr>
            <th className="px-4 py-3">Metal</th>
            <th className="px-4 py-3">Base</th>
            <th className="px-4 py-3">Buy / g</th>
            <th className="px-4 py-3">Sell / g</th>
            <th className="px-4 py-3">GST Sell / g</th>
            <th className="px-4 py-3">Sell / 10g</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {gold.map((row) => (
            <tr key={row.name}>
              <td className="px-4 py-3 font-semibold text-slate-950">{row.name}</td>
              <td className="px-4 py-3">{formatMoney(row.purity_rate_per_10g, currency)} / 10g</td>
              <td className="px-4 py-3">{formatMoney(row.buy_rate_per_gram, currency)}</td>
              <td className="px-4 py-3">{formatMoney(row.sell_rate_per_gram, currency)}</td>
              <td className="px-4 py-3">{formatMoney(row.gst_inclusive_sell_rate_per_gram, currency)}</td>
              <td className="px-4 py-3">{formatMoney(row.sell_rate_per_10g, currency)}</td>
            </tr>
          ))}
          {silver ? (
            <tr>
              <td className="px-4 py-3 font-semibold text-slate-950">Silver</td>
              <td className="px-4 py-3">{formatMoney(silver.raw_base_rate_per_kg, currency)} / kg</td>
              <td className="px-4 py-3">{formatMoney(silver.buy_rate_per_gram, currency)}</td>
              <td className="px-4 py-3">{formatMoney(silver.sell_rate_per_gram, currency)}</td>
              <td className="px-4 py-3">{formatMoney(silver.gst_inclusive_sell_rate_per_gram, currency)}</td>
              <td className="px-4 py-3">{formatMoney(silver.sell_rate_per_10g, currency)}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
