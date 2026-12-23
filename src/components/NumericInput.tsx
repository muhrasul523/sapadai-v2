import React, { useEffect, useState } from 'react';
import {
  sanitizeDecimalNumberText,
  sanitizeWholeNumberText,
} from '../utils/formatters';

export interface NumericInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange' | 'min' | 'max' | 'step'
  > {
  value: number | '' | null | undefined;
  onValueChange: (val: number) => void;
  /** Jika true, izinkan input tetap kosong dan kabarkan via onEmptyChange / onTextChange */
  allowEmpty?: boolean;
  /** Callback opsional bila user mengosongkan input saat allowEmpty=true */
  onEmptyChange?: (isEmpty: boolean) => void;
  /** Izinkan nilai desimal (contoh: 75.5) */
  allowDecimal?: boolean;
  /** Tampilkan pemisah ribuan titik untuk bilangan bulat (contoh: 1.500.000) */
  formatThousands?: boolean;
  min?: number;
  max?: number;
  /** Nilai cadangan saat blur bila dikosongkan dan allowEmpty=false (default: 0 atau min jika min > 0) */
  emptyFallback?: number;
}

function formatDisplayNumber(
  value: number | '' | null | undefined,
  allowDecimal: boolean,
  formatThousands: boolean,
  allowEmpty: boolean
): string {
  if (value === '' || value === null || value === undefined) {
    return allowEmpty ? '' : '0';
  }
  const n = Number(value);
  if (!Number.isFinite(n)) return allowEmpty ? '' : '0';
  if (!allowDecimal) {
    const intVal = Math.max(0, Math.round(n));
    return formatThousands ? intVal.toLocaleString('id-ID') : String(intVal);
  }
  return String(n);
}

/**
 * Input angka standar tanpa tombol panah naik/turun (spinner):
 * - Bisa di-Select All, dihapus habis, dan diketik ulang secara normal.
 * - Hanya menerima angka (atau desimal jika allowDecimal=true).
 * - Otomatis merapikan angka 0 di depan ("012" -> "12", "00" -> "0"), tapi "0" tetap valid.
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onValueChange,
  allowEmpty = false,
  onEmptyChange,
  allowDecimal = false,
  formatThousands = false,
  min,
  max,
  emptyFallback,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState<string>(() =>
    formatDisplayNumber(value, allowDecimal, formatThousands, allowEmpty)
  );

  // Sinkronkan tampilan dari luar hanya saat tidak sedang diketik agar Select All + Hapus tidak terpental ke 0
  useEffect(() => {
    if (!focused) {
      setText(formatDisplayNumber(value, allowDecimal, formatThousands, allowEmpty));
    }
  }, [value, focused, allowDecimal, formatThousands, allowEmpty]);

  const clampValue = (num: number): number => {
    let out = num;
    if (min !== undefined && out < min) out = min;
    if (max !== undefined && out > max) out = max;
    return out;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (allowDecimal) {
      const cleaned = sanitizeDecimalNumberText(raw);
      setText(cleaned);
      if (cleaned === '') {
        onEmptyChange?.(true);
        if (!allowEmpty) {
          onValueChange(0);
        }
        return;
      }
      onEmptyChange?.(false);
      const parsed = Number(cleaned);
      if (Number.isFinite(parsed)) {
        const next = max !== undefined && parsed > max ? max : parsed;
        if (max !== undefined && parsed > max) {
          setText(String(max));
        }
        onValueChange(next);
      }
      return;
    }

    const cleaned = sanitizeWholeNumberText(raw);
    if (cleaned === '') {
      setText('');
      onEmptyChange?.(true);
      if (!allowEmpty) {
        onValueChange(0);
      }
      return;
    }

    onEmptyChange?.(false);
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) return;

    const capped = max !== undefined && parsed > max ? max : parsed;
    setText(formatThousands ? capped.toLocaleString('id-ID') : String(capped));
    onValueChange(capped);
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(false);
    if (text.trim() === '') {
      if (allowEmpty) {
        onEmptyChange?.(true);
        setText('');
      } else {
        const fb =
          emptyFallback !== undefined
            ? emptyFallback
            : min !== undefined && min > 0
              ? min
              : 0;
        const clamped = clampValue(fb);
        onValueChange(clamped);
        setText(formatDisplayNumber(clamped, allowDecimal, formatThousands, false));
      }
    } else {
      const cleanStr = allowDecimal
        ? sanitizeDecimalNumberText(text)
        : sanitizeWholeNumberText(text);
      const parsed = Number(cleanStr);
      const clamped = clampValue(Number.isFinite(parsed) ? parsed : 0);
      onValueChange(clamped);
      setText(formatDisplayNumber(clamped, allowDecimal, formatThousands, false));
    }
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={text}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
    />
  );
};
