import { useState } from 'react';
import type { CurrencyCode } from '../types/finance';
import { formatCompactCurrency, formatCurrency } from '../utils/format';

export interface CategorySlice {
  categoryId: string;
  name: string;
  color: string;
  amount: number;
  percentage: number;
}

interface CategoryDonutProps {
  slices: CategorySlice[];
  totalExpense: number;
  currency: CurrencyCode;
  privacyMode: boolean;
  onSelectCategory?: (categoryId: string) => void;
}

export function CategoryDonut({
  slices,
  totalExpense,
  currency,
  privacyMode,
  onSelectCategory,
}: CategoryDonutProps) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const radius = 64;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  const segments = slices.reduce<Array<CategorySlice & { dashLength: number; dashOffset: number; nextCum: number }>>(
    (acc, slice) => {
      const prevCum = acc.length > 0 ? acc[acc.length - 1].nextCum : 0;
      const dashLength = (slice.percentage / 100) * circumference;
      const dashOffset = -prevCum * circumference;
      acc.push({
        ...slice,
        dashLength,
        dashOffset,
        nextCum: prevCum + slice.percentage / 100,
      });
      return acc;
    },
    []
  );

  const activeSlice = slices.find((s) => s.categoryId === activeId) ?? null;

  if (slices.length === 0 || totalExpense <= 0) {
    return (
      <div className="empty-state" style={{ padding: '28px 16px' }}>
        <p style={{ fontSize: '0.875rem' }}>Belum ada pengeluaran pada periode ini.</p>
      </div>
    );
  }

  return (
    <div className="donut-layout">
      <svg
        width="168"
        height="168"
        viewBox="0 0 168 168"
        role="img"
        aria-label="Distribusi pengeluaran per kategori"
      >
        <circle
          cx="84"
          cy="84"
          r={radius}
          fill="none"
          stroke="var(--bg-subtle)"
          strokeWidth={strokeWidth}
        />
        <g transform="rotate(-90 84 84)">
          {segments.map((seg) => {
            const isActive = activeId === seg.categoryId;
            return (
              <circle
                key={seg.categoryId}
                cx="84"
                cy="84"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={isActive ? strokeWidth + 3 : strokeWidth}
                strokeDasharray={`${Math.max(0, seg.dashLength - 2)} ${circumference}`}
                strokeDashoffset={seg.dashOffset}
                opacity={activeId && !isActive ? 0.35 : 1}
                style={{
                  cursor: onSelectCategory ? 'pointer' : 'default',
                  transition: 'opacity 160ms ease, stroke-width 160ms ease',
                }}
                onMouseEnter={() => setActiveId(seg.categoryId)}
                onMouseLeave={() => setActiveId(null)}
                onClick={() => onSelectCategory?.(seg.categoryId)}
              />
            );
          })}
        </g>
        <text
          x="84"
          y="78"
          textAnchor="middle"
          fill="var(--text-muted)"
          fontSize="10.5"
          fontWeight="600"
        >
          {activeSlice ? `${activeSlice.percentage.toFixed(0)}%` : 'TOTAL KELUAR'}
        </text>
        <text
          x="84"
          y="97"
          textAnchor="middle"
          fill="var(--text-primary)"
          fontSize="13.5"
          fontWeight="700"
          fontFamily="var(--font-mono)"
        >
          {formatCompactCurrency(
            activeSlice ? activeSlice.amount : totalExpense,
            currency,
            privacyMode
          )}
        </text>
      </svg>

      <div className="cat-rank-list">
        {slices.slice(0, 5).map((slice) => {
          const isActive = activeId === slice.categoryId;
          return (
            <div
              key={slice.categoryId}
              className={`cat-rank-row ${isActive ? 'active' : ''}`}
              onMouseEnter={() => setActiveId(slice.categoryId)}
              onMouseLeave={() => setActiveId(null)}
              onClick={() => onSelectCategory?.(slice.categoryId)}
              role={onSelectCategory ? 'button' : undefined}
              tabIndex={onSelectCategory ? 0 : undefined}
              onKeyDown={(e) => {
                if (onSelectCategory && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onSelectCategory(slice.categoryId);
                }
              }}
            >
              <div className="cat-rank-top">
                <span className="cat-rank-name">
                  <span
                    className="legend-dot"
                    style={{ backgroundColor: slice.color }}
                    aria-hidden="true"
                  />
                  {slice.name}
                </span>
                <span className="mono-num" style={{ fontWeight: 600, fontSize: '0.8rem' }}>
                  {formatCurrency(slice.amount, currency, privacyMode)}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div className="progress-track" style={{ height: 5 }}>
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.min(100, slice.percentage)}%`,
                      backgroundColor: slice.color,
                    }}
                  />
                </div>
                <span
                  className="mono-num"
                  style={{ fontSize: '0.72rem', color: 'var(--text-muted)', minWidth: 34, textAlign: 'end' }}
                >
                  {slice.percentage.toFixed(0)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
