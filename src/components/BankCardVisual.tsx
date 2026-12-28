import { useState } from 'react';
import { ArrowsLeftRight, Copy, Eye, EyeSlash, PencilSimple, Trash } from '@phosphor-icons/react';
import type { Account, CurrencyCode, FamilyMember } from '../types/finance';
import { detectBrandKey, getBrandByKey } from '../data/brandCatalog';
import { formatAccountNumber, formatCurrency, maskAccountNumber } from '../utils/format';
import { BrandLogo } from './BrandLogo';
import { UserAvatar } from './UserAvatar';

interface BankCardVisualProps {
  account: Account;
  balance: number;
  owner?: FamilyMember;
  currency: CurrencyCode;
  privacyMode: boolean;
  compact?: boolean;
  onTransfer?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onCopySuccess?: (msg: string) => void;
}

export function BankCardVisual({
  account,
  balance,
  owner,
  currency,
  privacyMode,
  compact = false,
  onTransfer,
  onEdit,
  onDelete,
  onCopySuccess,
}: BankCardVisualProps) {
  const [hideNumber, setHideNumber] = useState<boolean>(account.hideNumberByDefault ?? true);

  const brandKey = account.brandKey || detectBrandKey(`${account.institution} ${account.name}`);
  const brand = getBrandByKey(brandKey);
  const bgGradient =
    brand?.cardGradient ??
    `linear-gradient(135deg, ${account.color || '#2B525E'} 0%, #0C181C 145%)`;

  const rawNumber = account.accountNumber || (account.lastFour ? `••••${account.lastFour}` : '');
  const displayNumber = rawNumber
    ? hideNumber
      ? maskAccountNumber(rawNumber)
      : formatAccountNumber(rawNumber)
    : account.isShared
      ? 'Kantong Kas Bersama'
      : account.type === 'cash'
        ? 'Kas Fisik / Tunai'
        : 'Belum diisi';

  const handleCopy = async () => {
    if (!account.accountNumber) return;
    try {
      await navigator.clipboard.writeText(account.accountNumber);
      onCopySuccess?.(`No. rekening ${account.name} disalin`);
    } catch {
      onCopySuccess?.(`No. rekening: ${account.accountNumber}`);
    }
  };

  return (
    <article
      className="bank-card-visual"
      style={{
        background: bgGradient,
        minHeight: compact ? 158 : 188,
        padding: compact ? '15px 16px' : '18px 20px',
      }}
    >
      {/* Top Row: Brand Logo + Name + Chip */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <BrandLogo
            brandKey={brandKey}
            text={`${account.institution} ${account.name}`}
            size={compact ? 34 : 38}
          />
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontWeight: 700,
                fontSize: compact ? '0.88rem' : '0.96rem',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {account.name}
            </div>
            <div style={{ fontSize: '0.72rem', opacity: 0.82 }}>
              {brand?.label ?? account.institution}
            </div>
          </div>
        </div>
        <span className="bank-card-chip" aria-hidden="true" />
      </div>

      {/* Middle Row: Balance or Credit Card Bill */}
      <div style={{ position: 'relative', zIndex: 1 }}>
        <div style={{ fontSize: '0.68rem', letterSpacing: '0.06em', textTransform: 'uppercase', opacity: 0.78 }}>
          {account.type === 'credit'
            ? balance < 0
              ? 'Tagihan Berjalan'
              : balance > 0
                ? 'Saldo Lebih Bayar'
                : 'Tagihan Kartu Kredit'
            : 'Saldo Tersedia'}
        </div>
        <div
          className="mono-num"
          style={{
            fontSize: compact ? '1.18rem' : '1.38rem',
            fontWeight: 800,
            marginTop: 2,
            color: balance < 0 ? '#FECACA' : '#FFFFFF',
          }}
        >
          {account.type === 'credit' && balance < 0
            ? formatCurrency(Math.abs(balance), currency, privacyMode)
            : formatCurrency(balance, currency, privacyMode)}
        </div>
        {account.type === 'credit' && typeof account.creditLimit === 'number' && account.creditLimit > 0 && (
          <div className="mono-num" style={{ fontSize: '0.7rem', opacity: 0.84, marginTop: 2 }}>
            Sisa limit: {formatCurrency(Math.max(0, account.creditLimit - Math.max(0, -balance)), currency, privacyMode)}
          </div>
        )}
      </div>

      {/* Bottom Row: Account Number with Eye Toggle + Owner + Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <span
              className="mono-num"
              style={{
                fontSize: '0.78rem',
                letterSpacing: '0.06em',
                opacity: 0.92,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {displayNumber}
            </span>
            {rawNumber && (
              <button
                type="button"
                className="bank-card-icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={() => setHideNumber((v) => !v)}
                aria-label={hideNumber ? 'Tampilkan nomor rekening' : 'Sembunyikan nomor rekening'}
                title={hideNumber ? 'Tampilkan nomor rekening' : 'Sembunyikan nomor rekening'}
              >
                {hideNumber ? <Eye size={13} aria-hidden="true" /> : <EyeSlash size={13} aria-hidden="true" />}
              </button>
            )}
            {account.accountNumber && (
              <button
                type="button"
                className="bank-card-icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={() => void handleCopy()}
                aria-label={`Salin nomor rekening ${account.name}`}
                title="Salin nomor rekening"
              >
                <Copy size={12} aria-hidden="true" />
              </button>
            )}
          </div>

          {owner && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.7rem', fontWeight: 600, opacity: 0.92 }}>
              <UserAvatar name={owner.name} avatarUrl={owner.avatarUrl} color="rgba(255,255,255,0.22)" size={20} />
              <span style={{ maxWidth: 80, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {owner.name.split(' ')[0]}
              </span>
            </div>
          )}
        </div>

        {(onTransfer || onEdit || onDelete) && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              paddingTop: 8,
              borderTop: '1px solid rgba(255, 255, 255, 0.16)',
            }}
          >
            {onTransfer ? (
              <button
                type="button"
                onClick={onTransfer}
                style={{
                  background: 'rgba(255, 255, 255, 0.18)',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255, 255, 255, 0.28)',
                  borderRadius: 999,
                  padding: '5px 12px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <ArrowsLeftRight size={13} weight="bold" aria-hidden="true" />
                Transfer
              </button>
            ) : (
              <span />
            )}

            <div style={{ display: 'inline-flex', gap: 6 }}>
              {onEdit && (
                <button
                  type="button"
                  className="bank-card-icon-btn"
                  onClick={onEdit}
                  aria-label={`Edit rekening ${account.name}`}
                >
                  <PencilSimple size={14} aria-hidden="true" />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  className="bank-card-icon-btn"
                  onClick={onDelete}
                  aria-label={`Hapus rekening ${account.name}`}
                >
                  <Trash size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
