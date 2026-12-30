// Vai trò file: Lớp vẽ đường/cột của TrendPlot bằng EvilCharts. Trục, tooltip và thao tác nằm ở TrendPlot.

import { EvilBarChart } from '@/components/evilcharts/charts/recharts-bar-chart';
import { EvilLineChart } from '@/components/evilcharts/charts/recharts-line-chart';
import type { ChartConfig } from '@/components/evilcharts/ui/recharts-chart';

type Props = {
  series: { key: string; label: string; color: string; values: (number | null)[] }[];
  scale: number; bars: boolean; active: number | null;
};

// Khung vẽ rộng hơn vùng trục 8px mỗi phía để nét và chấm sát mép không bị cắt.
const margin = { top: 8, right: 8, bottom: 8, left: 8 };

export default function TrendCanvas({ series, scale, bars, active }: Props) {
  // Dùng khóa s0, s1... vì tên biến CSS của EvilCharts không nhận mọi ký tự trong key gốc.
  const config: ChartConfig = Object.fromEntries(series.map((s, j) => ['s' + j, { label: s.label, colors: { light: [s.color], dark: [s.color] } }]));
  const data: Record<string, number | null>[] = (series[0]?.values ?? []).map((_, i) =>
    Object.fromEntries([['i', i], ...series.map((s, j) => ['s' + j, s.values[i] ?? null])]));
  const className = 'absolute -inset-2 aspect-auto w-auto';

  if (bars) return <div aria-hidden><EvilBarChart data={data} config={config} className={className} barGap={2}
    chartProps={{ margin, barCategoryGap: '12.5%', accessibilityLayer: false }}>
    <EvilBarChart.XAxis dataKey="i" hide />
    <EvilBarChart.YAxis domain={[0, scale]} hide />
    {series.map((s, j) => <EvilBarChart.Bar key={s.key} dataKey={'s' + j}
      // EvilCharts vẽ cột thấp hơn 3px; tối thiểu 6px để giá trị 0 vẫn thấy một vạch.
      barProps={{ dataKey: 's' + j, maxBarSize: 36, minPointSize: v => v == null ? 0 : 6 }} />)}
  </EvilBarChart></div>;

  return <div aria-hidden><EvilLineChart data={data} config={config} className={className} chartProps={{ margin, accessibilityLayer: false }}>
    {/* Trục số với nửa ô ở hai đầu để mốc trùng vị trí nhãn ngày và cột. */}
    <EvilLineChart.XAxis dataKey="i" type="number" domain={[-.5, data.length - .5]} hide />
    <EvilLineChart.YAxis domain={[0, scale]} hide />
    {series.map((s, j) => <EvilLineChart.Line key={s.key} dataKey={'s' + j} strokeWidth={2.5}
      lineProps={{
        dataKey: 's' + j,
        // Màu đặc: gradient mặc định của EvilCharts làm mất đường nằm ngang tuyệt đối.
        stroke: s.color, strokeLinejoin: 'round', strokeLinecap: 'round',
        dot: ({ cx, cy, index = -1 }) => {
          const single = s.values[index - 1] == null && s.values[index + 1] == null;
          return s.values[index] != null && (active === index || single)
            ? <circle key={index} cx={cx} cy={cy} r={active === index ? 5 : 3.5} fill={s.color} stroke="var(--color-panel)" strokeWidth={2} />
            : <g key={index} />;
        }
      }} />)}
  </EvilLineChart></div>;
}
