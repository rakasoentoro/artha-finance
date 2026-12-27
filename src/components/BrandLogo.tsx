import React from 'react';
import { detectBrandKey, getBrandByKey } from '../data/brandCatalog';

interface BrandLogoProps {
  brandKey?: string | null;
  text?: string | null;
  size?: number;
  fallback?: React.ReactNode;
  className?: string;
}

function renderBrandSvg(key: string, size: number): React.ReactNode {
  const s = Math.round(size * 0.72);
  switch (key) {
    case 'bca':
      return (
        <svg viewBox="0 0 64 28" width={s * 1.15} height={s * 0.52} aria-hidden="true">
          <circle cx="10" cy="14" r="6" fill="none" stroke="#FFFFFF" strokeWidth="2.5" opacity="0.9" />
          <path d="M10 8a6 6 0 0 1 6 6" fill="none" stroke="#4FC3F7" strokeWidth="2.5" strokeLinecap="round" />
          <text x="20" y="20" fill="#FFFFFF" fontSize="16" fontWeight="900" fontFamily="system-ui, sans-serif" letterSpacing="-0.5">
            BCA
          </text>
        </svg>
      );
    case 'bri':
      return (
        <svg viewBox="0 0 64 28" width={s * 1.15} height={s * 0.52} aria-hidden="true">
          <rect x="4" y="6" width="12" height="16" rx="3" fill="#F37021" />
          <path d="M7 18V10h3.5a2 2 0 0 1 0 4H7m3.5 0a2 2 0 0 1 0 4H7" stroke="#FFFFFF" strokeWidth="1.6" fill="none" />
          <text x="21" y="20" fill="#FFFFFF" fontSize="16" fontWeight="900" fontFamily="system-ui, sans-serif">
            BRI
          </text>
        </svg>
      );
    case 'mandiri':
      return (
        <svg viewBox="0 0 64 28" width={s * 1.15} height={s * 0.52} aria-hidden="true">
          <path d="M6 16c6-7 14-7 20 0-6-3-14-3-20 0z" fill="#FFB800" />
          <path d="M16 11c5-5 12-5 18 1-5-2-13-2-18-1z" fill="#FFE066" />
          <text x="8" y="24" fill="#FFFFFF" fontSize="10.5" fontWeight="800" fontFamily="system-ui, sans-serif" letterSpacing="0.2">
            mandiri
          </text>
        </svg>
      );
    case 'bni':
      return (
        <svg viewBox="0 0 64 28" width={s * 1.15} height={s * 0.52} aria-hidden="true">
          <rect x="4" y="5" width="56" height="18" rx="4" fill="none" />
          <text x="14" y="20" fill="#FFFFFF" fontSize="17" fontWeight="900" fontFamily="system-ui, sans-serif">
            BNI
          </text>
          <rect x="46" y="7" width="8" height="4" rx="1" fill="#F15A24" />
        </svg>
      );
    case 'bsi':
      return (
        <svg viewBox="0 0 64 28" width={s * 1.15} height={s * 0.52} aria-hidden="true">
          <polygon points="14,5 16.5,11 22,11 17.5,14.5 19.2,20 14,16.5 8.8,20 10.5,14.5 6,11 11.5,11" fill="#F7A600" />
          <text x="24" y="20" fill="#FFFFFF" fontSize="16" fontWeight="900" fontFamily="system-ui, sans-serif">
            BSI
          </text>
        </svg>
      );
    case 'seabank':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <path d="M9 17c4-5 10-5 14 0 3 3 7 3 8 1M9 24c4-5 10-5 14 0 3 3 7 3 8 1" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'jago':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <circle cx="20" cy="20" r="14" fill="#FFAE00" />
          <text x="20" y="25" textAnchor="middle" fill="#1D1D1D" fontSize="14" fontWeight="900" fontFamily="system-ui, sans-serif">
            J
          </text>
        </svg>
      );
    case 'blu':
      return (
        <svg viewBox="0 0 48 28" width={s * 1.05} height={s * 0.62} aria-hidden="true">
          <text x="24" y="20" textAnchor="middle" fill="#FFFFFF" fontSize="19" fontWeight="900" fontFamily="system-ui, sans-serif" letterSpacing="-1">
            blu
          </text>
        </svg>
      );
    case 'cimb':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <polygon points="10,12 22,12 28,20 22,28 10,28 16,20" fill="#FFFFFF" />
          <polygon points="20,16 26,16 30,20 26,24 20,24 24,20" fill="#E53935" />
        </svg>
      );
    case 'gopay':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <rect x="6" y="11" width="28" height="20" rx="6" fill="#FFFFFF" />
          <circle cx="26" cy="21" r="4" fill="#00AED6" />
          <rect x="11" y="17" width="8" height="4" rx="2" fill="#00AED6" />
        </svg>
      );
    case 'ovo':
      return (
        <svg viewBox="0 0 48 28" width={s * 1.08} height={s * 0.62} aria-hidden="true">
          <text x="24" y="20" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="900" fontFamily="system-ui, sans-serif" letterSpacing="0.5">
            OVO
          </text>
        </svg>
      );
    case 'dana':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <path d="M8 15c4-3 8-3 12 0 4 3 8 3 12 0v12c-4 3-8 3-12 0-4-3-8-3-12 0z" fill="#FFFFFF" />
        </svg>
      );
    case 'shopeepay':
    case 'shopee':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <path d="M10 14h20l-1.5 19h-17z" fill="#FFFFFF" />
          <path d="M15 14a5 5 0 0 1 10 0" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
          <text x="20" y="28" textAnchor="middle" fill="#EE4D2D" fontSize="13" fontWeight="900" fontFamily="system-ui, sans-serif">
            S
          </text>
        </svg>
      );
    case 'linkaja':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <text x="20" y="18" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800" fontFamily="system-ui, sans-serif">
            Link
          </text>
          <text x="20" y="29" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="900" fontFamily="system-ui, sans-serif">
            Aja!
          </text>
        </svg>
      );
    case 'bibit':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <path d="M20 31V18" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M20 20c-7 0-10-4-10-10 6 0 10 4 10 10z" fill="#FFFFFF" />
          <path d="M20 17c7 0 10-4 10-9-6 0-10 3-10 9z" fill="#B9F6CA" />
        </svg>
      );
    case 'cash':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <rect x="6" y="11" width="28" height="18" rx="4" fill="none" stroke="#FFFFFF" strokeWidth="2.6" />
          <circle cx="20" cy="20" r="4.5" fill="#FFFFFF" />
        </svg>
      );
    case 'netflix':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <path d="M11 6h5.5l7 18.5V6H29v28h-5.5l-7-18.5V34H11z" fill="#E50914" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <polygon points="16,12 29,20 16,28" fill="#FFFFFF" />
        </svg>
      );
    case 'spotify':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <circle cx="20" cy="20" r="15" fill="#1DB954" />
          <path d="M11 16c6-2 13-1.5 18.5 1.5M12.5 21.5c5-1.5 10.5-1 15 1.5M14 26.5c4-1 8-0.7 11.5 1" fill="none" stroke="#191414" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'apple':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <path d="M26 21c0-3 2.5-4.5 2.6-4.6-1.4-2-3.6-2.3-4.4-2.3-1.9-.2-3.7 1.1-4.6 1.1s-2.4-1.1-4-1c-2 0-3.9 1.2-4.9 3-2.1 3.6-.5 9 1.5 12 1 1.4 2.2 3 3.8 2.9 1.5-.1 2.1-1 3.9-1s2.3 1 3.9 1c1.6 0 2.7-1.4 3.6-2.9 1.2-1.7 1.6-3.3 1.7-3.4-.1 0-3.1-1.2-3.1-4.8z" fill="#FFFFFF" />
          <path d="M22.5 11.5c.8-1 1.4-2.4 1.2-3.8-1.2.1-2.6.8-3.4 1.8-.7.9-1.4 2.3-1.2 3.7 1.3.1 2.6-.7 3.4-1.7z" fill="#FFFFFF" />
        </svg>
      );
    case 'google':
      return (
        <svg viewBox="0 0 48 48" width={s} height={s} aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
        </svg>
      );
    case 'pln':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <polygon points="23,5 10,22 19,22 17,35 30,18 21,18" fill="#FFF200" />
        </svg>
      );
    case 'internet':
    case 'biznet':
    case 'indihome':
    case 'myrepublic':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <path d="M6 16c8-7 20-7 28 0M11 22c5-4.5 13-4.5 18 0M16 28c2.2-2 5.8-2 8 0" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="20" cy="32" r="2.2" fill="#FFFFFF" />
        </svg>
      );
    case 'pdam':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <path d="M20 7c6 8 10 13 10 18a10 10 0 0 1-20 0c0-5 4-10 10-18z" fill="#FFFFFF" />
        </svg>
      );
    case 'tokopedia':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <rect x="8" y="13" width="24" height="20" rx="5" fill="#FFFFFF" />
          <path d="M14 13a6 6 0 0 1 12 0" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
          <circle cx="16" cy="22" r="2.6" fill="#03AC0E" />
          <circle cx="24" cy="22" r="2.6" fill="#03AC0E" />
        </svg>
      );
    case 'gojek':
    case 'grab':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <circle cx="20" cy="20" r="12" fill="none" stroke="#FFFFFF" strokeWidth="4.5" />
          <circle cx="20" cy="20" r="4" fill="#FFFFFF" />
        </svg>
      );
    case 'pertamina':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <polygon points="10,28 16,12 22,12 16,28" fill="#FFFFFF" />
          <polygon points="20,28 24,18 30,18 26,28" fill="#ED1C24" />
          <polygon points="17,10 25,10 28,15 20,15" fill="#8CC63F" />
        </svg>
      );
    case 'mcdonalds':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <path d="M8 31c1-16 4-22 7-22s5 6 5 15c0-9 2-15 5-15s6 6 7 22" fill="none" stroke="#FFC72C" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case 'amazon':
      return (
        <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
          <text x="20" y="24" textAnchor="middle" fill="#FFFFFF" fontSize="22" fontWeight="800" fontFamily="system-ui, sans-serif">
            a
          </text>
          <path d="M10 28c6 4.5 14 4.5 20 0" fill="none" stroke="#FF9900" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    default:
      return null;
  }
}

export function BrandLogo({ brandKey, text, size = 38, fallback, className }: BrandLogoProps) {
  const resolvedKey = brandKey || detectBrandKey(text);
  const brand = getBrandByKey(resolvedKey);

  if (!brand) {
    return fallback ? <>{fallback}</> : null;
  }

  const customSvg = renderBrandSvg(brand.key, size);

  return (
    <span
      className={className}
      title={brand.label}
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(8, Math.round(size * 0.27)),
        background: brand.bg,
        color: brand.fg,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        fontWeight: 800,
        fontSize: Math.max(9, Math.round(size * 0.28)),
        letterSpacing: '-0.02em',
        border: brand.key === 'google' ? '1px solid var(--border-subtle)' : 'none',
        boxShadow: '0 2px 6px rgba(0, 0, 0, 0.14)',
        overflow: 'hidden',
        userSelect: 'none',
      }}
      aria-label={brand.label}
    >
      {customSvg ?? brand.shortLabel.slice(0, 4)}
    </span>
  );
}
