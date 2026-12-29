// Vai trò file: Thanh chọn một trong vài mục, dùng SegmentedControl của BoardUI.

import { SegmentedControl, SegmentedControlItem } from '@/components/base/segmented-control/segmented-control';

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly (readonly [value: T, label: string])[];
  onChange: (value: T) => void;
}) {
  return (
    <SegmentedControl aria-label={label} className="max-w-full flex-wrap" selectedKeys={[value]}
      onSelectionChange={keys => { for (const key of keys) onChange(key as T); }}>
      {options.map(([key, text]) => <SegmentedControlItem key={key} id={key}>{text}</SegmentedControlItem>)}
    </SegmentedControl>
  );
}
