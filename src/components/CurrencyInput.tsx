import React from 'react';
import type { CurrencyCode } from '../types/finance';
import { formatCurrencyInput, getCurrencyPrefix, parseCurrencyInput } from '../utils/format';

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
  const displayValue = value === '' ? '' : formatCurrencyInput(value, currency, allowNegative);
  const defaultPlaceholder = placeholder ?? `${getCurrencyPrefix(currency)}120.000`;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!raw.trim()) {
      onChange('');
      return;
    }
    const digits = raw.replace(/\D/g, '');
    if (!digits) {
      onChange('');
      return;
    }
    const parsed = parseCurrencyInput(raw, allowNegative);
    onChange(parsed);
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      required={required}
      className={className}
      style={style}
      placeholder={defaultPlaceholder}
      value={displayValue}
      onChange={handleChange}
      disabled={disabled}
      {...rest}
    />
  );
}
