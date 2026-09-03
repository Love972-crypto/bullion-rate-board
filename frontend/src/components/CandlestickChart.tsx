import type { CandlePoint } from '../types';

type Props = {
  title: string;
  subtitle: string;
  candles: CandlePoint[];
  currency: string;
};

const WIDTH = 640;
const HEIGHT = 220;
const PAD_X = 42;
const PAD_TOP = 20;
const PAD_BOTTOM = 34;

function money(value: number, currency: string) {
  return `${currency}${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function timeLabel(value?: string) {
  if (!value) return '';
  return new Date(value).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export default function CandlestickChart({ title, subtitle, candles, currency }: Props) {
  const visible = candles.slice(-64);
  const values = visible.flatMap((item) => [item.high, item.low]);
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 1;
  const spread = Math.max(max - min, 1);
  const low = min - spread * 0.08;
  const high = max + spread * 0.08;
  const chartWidth = WIDTH - PAD_X * 2;
  const chartHeight = HEIGHT - PAD_TOP - PAD_BOTTOM;
  const step = visible.length > 0 ? chartWidth / visible.length : chartWidth;
  const candleWidth = Math.max(4, Math.min(12, step * 0.52));
  const last = visible[visible.length - 1];

  const y = (value: number) => PAD_TOP + ((high - value) / (high - low)) * chartHeight;

  return (
    <article className="rounded-md border border-bullion-line bg-bullion-panel p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-base font-semibold text-bullion-gold">{title}</div>
          <div className="text-xs text-slate-400">{subtitle}</div>
        </div>
        <div className="text-right">
          <div className="text-lg font-black text-bullion-pale">{last ? money(last.close, currency) : '-'}</div>
          <div className="text-xs text-slate-400">{last ? timeLabel(last.time) : 'Waiting'}</div>
        </div>
      </div>
      <div className="mt-3 h-56 w-full overflow-hidden rounded-md border border-bullion-line/80 bg-[#111820]">
        {visible.length < 2 ? (
          <div className="grid h-full place-items-center text-sm text-slate-400">Waiting for live candles</div>
        ) : (
          <svg className="h-full w-full" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${title} candlestick chart`} preserveAspectRatio="none">
            {[0, 1, 2, 3].map((line) => {
              const lineY = PAD_TOP + (chartHeight / 3) * line;
              const value = high - ((high - low) / 3) * line;
              return (
                <g key={line}>
                  <line x1={PAD_X} x2={WIDTH - PAD_X} y1={lineY} y2={lineY} stroke="#26313a" strokeWidth="1" />
                  <text x={WIDTH - PAD_X + 8} y={lineY + 4} fill="#94a3b8" fontSize="11">
                    {money(value, currency)}
                  </text>
                </g>
              );
            })}
            {visible.map((item, index) => {
              const center = PAD_X + step * index + step / 2;
              const up = item.close >= item.open;
              const color = up ? '#34d399' : '#fb7185';
              const openY = y(item.open);
              const closeY = y(item.close);
              const bodyY = Math.min(openY, closeY);
              const bodyHeight = Math.max(2, Math.abs(closeY - openY));
              return (
                <g key={`${item.epoch}-${index}`}>
                  <line x1={center} x2={center} y1={y(item.high)} y2={y(item.low)} stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
                  <rect x={center - candleWidth / 2} y={bodyY} width={candleWidth} height={bodyHeight} rx="1.5" fill={color} opacity="0.92" />
                </g>
              );
            })}
            <text x={PAD_X} y={HEIGHT - 12} fill="#94a3b8" fontSize="11">
              {timeLabel(visible[0]?.time)}
            </text>
            <text x={WIDTH - PAD_X - 48} y={HEIGHT - 12} fill="#94a3b8" fontSize="11">
              {timeLabel(last?.time)}
            </text>
          </svg>
        )}
      </div>
    </article>
  );
}
