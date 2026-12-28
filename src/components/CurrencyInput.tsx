import React, { useState } from 'react';
import type { CurrencyCode } from '../types/finance';
import {
  currencyAllowsDecimals,
  formatCurrencyInput,
  getCurrencyPrefix,
  parseCurrencyInput,
} from '../utils/format';

interface CurrencyInputProps {
  id?: string;
  value: number | '';
  onChange: (next: number | '') => void;
  currency?: CurrencyCode;
  allowNegative?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  'aria-describedby'?: string;
  'aria-invalid'?: 'true' | 'false';
  'aria-label'?: string;
  disabled?: boolean;
}

export function CurrencyInput({
  id,
  value,
  onChange,
  currency = 'IDR',
  allowNegative = false,
  required = false,
  placeholder,
  className = 'input mono-num',
  style,
  disabled,
  ...rest
}: CurrencyInputProps) {
  const [draftText, setDraftText] = useState<string | null>(null);
  const allowsDec = currencyAllowsDecimals(currency);

  const canonicalDisplay = value === '' ? '' : formatCurrencyInput(value, currency, allowNegative);
  const displayValue =
    allowsDec &&
    draftText !== null &&
    (value === ''
      ? !draftText.replace(/\D/g, '')
      : parseCurrencyInput(draftText, allowNegative, currency) === value)
      ? draftText
      : canonicalDisplay;

  const defaultPlaceholder =
    placeholder ??
    (currency === 'IDR'
      ? `${getCurrencyPrefix(currency)}120.000`
      : currency === 'EUR'
        ? `${getCurrencyPrefix(currency)}120,50`
        : `${getCurrencyPrefix(currency)}120.50`);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!raw.trim()) {
      setDraftText(null);
      onChange('');
      return;
    }

    const digits = raw.replace(/\D/g, '');
    const isJustNegativePrefix = allowNegative && raw.trim().startsWith('-') && !digits;
    if (!digits) {
      setDraftText(isJustNegativePrefix ? `-${getCurrencyPrefix(currency)}` : null);
      onChange('');
      return;
    }

    if (!allowsDec) {
      const parsed = parseCurrencyInput(raw, allowNegative, currency);
      onChange(parsed);
      return;
    }

    const formattedDraft = formatCurrencyInput(raw, currency, allowNegative);
    setDraftText(formattedDraft);
    const parsed = parseCurrencyInput(formattedDraft, allowNegative, currency);
    onChange(parsed);
  };

  return (
    <input
      id={id}
      type="text"
      inputMode={allowsDec ? 'decimal' : 'numeric'}
      autoComplete="off"
      required={required}
      className={className}
      style={style}
      placeholder={defaultPlaceholder}
      value={displayValue}
      onChange={handleChange}
      onBlur={() => setDraftText(null)}
      disabled={disabled}
      {...rest}
    />
  );
}
