import { useState } from 'react';

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds || 0));
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  if (mins < 60) return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

export interface TrendPoint {
  date: string;
  signups: number;
  page_views: number;
  avg_stay_seconds: number;
  listings: number;
  enquiries: number;
  ai_searches: number;
  matches: number;
  messages: number;
}

type TrendMetricKey =
  | 'page_views'
  | 'avg_stay_seconds'
  | 'signups'
  | 'enquiries'
  | 'ai_searches'
  | 'matches';

const METRIC_OPTIONS: Array<{ key: TrendMetricKey; label: string; color: string }> = [
  { key: 'page_views', label: 'Page Views', color: '#E65A24' },
  { key: 'avg_stay_seconds', label: 'Avg Stay (s)', color: '#0F2442' },
  { key: 'signups', label: 'Signups', color: '#137333' },
  { key: 'enquiries', label: 'Enquiries', color: '#B45309' },
  { key: 'ai_searches', label: 'AI Searches', color: '#7C3AED' },
  { key: 'matches', label: 'Matches', color: '#0369A1' },
];

export function TrendSvgChart({ data }: { data: TrendPoint[] }) {
  const [selectedMetric, setSelectedMetric] = useState<TrendMetricKey>('page_views');
  const activeOption =
    METRIC_OPTIONS.find((opt) => opt.key === selectedMetric) || METRIC_OPTIONS[0];

  const width = 680;
  const height = 210;
  const padX = 34;
  const padY = 20;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const values = data.map((d) => d[selectedMetric]);
  const maxVal = Math.max(1, ...values);

  const points = data.map((d, idx) => {
    const x = data.length <= 1 ? padX + plotW / 2 : padX + (idx / (data.length - 1)) * plotW;
    const y = padY + plotH - (d[selectedMetric] / maxVal) * plotH;
    return { x, y, point: d, val: d[selectedMetric] };
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
      : '';

  const totalValue = values.reduce((sum, v) => sum + v, 0);
  const peakPoint = points.reduce((best, cur) => (cur.val > best.val ? cur : best), points[0]);

  return (
    <div>
      <div className="bhk-admin-chart-head">
        <div className="bhk-inline-badges">
          {METRIC_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              className={`bhk-chip-btn ${selectedMetric === opt.key ? 'active' : ''}`}
              onClick={() => setSelectedMetric(opt.key)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="bhk-admin-chart-summary">
          <span>
            {selectedMetric === 'avg_stay_seconds' ? 'Window avg' : 'Total'}:{' '}
            <strong>
              {selectedMetric === 'avg_stay_seconds'
                ? formatDuration(data.length ? Math.round(totalValue / data.length) : 0)
                : totalValue}
            </strong>
          </span>
          {peakPoint && (
            <span>
              Peak: <strong>{peakPoint.val}</strong> ({peakPoint.point.date.slice(5)})
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="bhk-trend-svg"
        role="img"
        aria-label={`${activeOption.label} daily trend`}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padY + plotH - ratio * plotH;
          const labelVal = Math.round(maxVal * ratio);
          return (
            <g key={ratio}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#E5EAF2"
                strokeDasharray="3 3"
              />
              <text x={padX - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#6E7D94">
                {labelVal}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill={activeOption.color} fillOpacity="0.1" />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={activeOption.color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((pt, idx) => {
          const showLabel =
            data.length <= 8 || idx === 0 || idx === data.length - 1 || idx % 3 === 0;
          return (
            <g key={pt.point.date}>
              <circle cx={pt.x} cy={pt.y} r="3.6" fill={activeOption.color} stroke="#FFFFFF" strokeWidth="1.5">
                <title>{`${pt.point.date}: ${pt.val}`}</title>
              </circle>
              {showLabel && (
                <text
                  x={pt.x}
                  y={height - 4}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#6E7D94"
                >
                  {pt.point.date.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function FunnelBars({
  stages,
}: {
  stages: Array<{ stage: string; count: number; pct_of_users: number }>;
}) {
  return (
    <div className="bhk-funnel-list">
      {stages.map((item, idx) => (
        <div key={item.stage} className="bhk-funnel-row">
          <div className="bhk-funnel-label">
            <span>
              {idx + 1}. {item.stage}
            </span>
            <strong>
              {item.count} ({item.pct_of_users}%)
            </strong>
          </div>
          <div className="bhk-funnel-track">
            <div
              className="bhk-funnel-fill"
              style={{ width: `${Math.min(100, Math.max(4, item.pct_of_users))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
