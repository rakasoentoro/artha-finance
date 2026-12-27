import { ArrowsLeftRight, PencilSimple } from '@phosphor-icons/react';
import { ModalDialog } from './ModalDialog';
import { ReceiptHeaderIllustration } from './EditorialArt';
import { BrandLogo } from './BrandLogo';
import { UserAvatar } from './UserAvatar';
import { CategoryIcon } from './IconResolver';
import { useFinance } from '../context/FinanceContext';
import type { Transaction } from '../types/finance';
import { formatCurrency, formatDateID } from '../utils/format';

interface TransactionReceiptModalProps {
  transaction: Transaction | null;
  onClose: () => void;
  onEdit: (tx: Transaction) => void;
}

export function TransactionReceiptModal({
  transaction,
  onClose,
  onEdit,
}: TransactionReceiptModalProps) {
  const { state } = useFinance();
  if (!transaction) {
    return (
      <ModalDialog open={false} onClose={onClose} title="Bukti Transaksi" size="sm">
        <></>
      </ModalDialog>
    );
  }

  const acc = state.accounts.find((a) => a.id === transaction.accountId);
  const toAcc = transaction.toAccountId
    ? state.accounts.find((a) => a.id === transaction.toAccountId)
    : undefined;
  const cat = state.categories.find((c) => c.id === transaction.categoryId);
  const member = state.members.find((m) => m.id === (transaction.memberId ?? acc?.ownerMemberId));

  const isIncome = transaction.type === 'income';
  const isTransfer = transaction.type === 'transfer';

  return (
    <ModalDialog open={Boolean(transaction)} onClose={onClose} title="Bukti Transaksi" size="sm">
      <div className="dialog-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <ReceiptHeaderIllustration />
        </div>

        <div className="receipt-card-stone">
          <span className="receipt-status-pill">Berhasil</span>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: '0.8rem', opacity: 0.72 }}>
              {isTransfer ? 'Nominal Transfer' : isIncome ? 'Pemasukan' : 'Pengeluaran'}
            </span>
            <span className="mono-num" style={{ fontSize: '1.2rem', fontWeight: 800 }}>
              {isIncome ? '+' : isTransfer ? '' : '-'}
              {formatCurrency(transaction.amount, state.settings.currency, state.settings.privacyMode)}
            </span>
          </div>

          <div
            style={{
              background: 'rgba(255,255,255,0.68)',
              borderRadius: 14,
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <BrandLogo
              brandKey={acc?.brandKey}
              text={`${transaction.merchant ?? ''} ${transaction.description} ${acc?.name ?? ''}`}
              size={36}
              fallback={
                <span
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: '#0C181C',
                    color: '#FFFFFF',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  {isTransfer ? <ArrowsLeftRight size={17} /> : <CategoryIcon name={cat?.icon ?? 'Receipt'} size={17} />}
                </span>
              }
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{transaction.description}</div>
              <div style={{ fontSize: '0.73rem', opacity: 0.72 }}>
                {isTransfer
                  ? `${acc?.name ?? '-'} → ${toAcc?.name ?? '-'}`
                  : `${acc?.name ?? '-'}${transaction.merchant ? ` · ${transaction.merchant}` : ''}`}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: '0.78rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ opacity: 0.7 }}>Tanggal</span>
              <strong className="mono-num">{formatDateID(transaction.date, 'medium')}</strong>
            </div>
            {!isTransfer && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ opacity: 0.7 }}>Kategori</span>
                <strong>{cat?.name ?? 'Umum'}</strong>
              </div>
            )}
            {member && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ opacity: 0.7 }}>Oleh</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                  <UserAvatar name={member.name} avatarUrl={member.avatarUrl} color={member.color} size={20} />
                  {member.name}
                </span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ opacity: 0.7 }}>No. Ref</span>
              <span className="mono-num" style={{ fontWeight: 600 }}>{transaction.id.toUpperCase()}</span>
            </div>
            {transaction.notes && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ opacity: 0.7 }}>Catatan</span>
                <span style={{ textAlign: 'end', maxWidth: '65%' }}>{transaction.notes}</span>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          className="btn"
          style={{
            width: '100%',
            minHeight: 44,
            borderRadius: 999,
            background: 'var(--hero-teal)',
            color: '#FFFFFF',
          }}
          onClick={() => {
            onClose();
            onEdit(transaction);
          }}
        >
          <PencilSimple size={15} weight="bold" aria-hidden="true" />
          Edit Transaksi
        </button>

        <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'center' }} onClick={onClose}>
          Selesai
        </button>
      </div>
    </ModalDialog>
  );
}
