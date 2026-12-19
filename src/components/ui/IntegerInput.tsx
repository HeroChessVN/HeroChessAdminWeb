import { useState, type InputHTMLAttributes } from 'react';
import { formatCoin, ungroupInteger } from '../../lib/format';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value: string;
  onValueChange: (value: string) => void;
};

// Chỉnh sửa chuỗi chữ số gốc để con trỏ không nhảy khi thêm dấu phân cách.
export function IntegerInput({ value, onValueChange, onFocus, onBlur, ...props }: Props) {
  const [editing, setEditing] = useState(false);
  return <input {...props} type="text" inputMode="numeric"
    value={editing || !value ? value : formatCoin(value)}
    onFocus={event => { setEditing(true); onFocus?.(event); }}
    onBlur={event => { setEditing(false); onBlur?.(event); }}
    onChange={event => onValueChange(ungroupInteger(event.target.value))}
  />;
}
