import { Pressable } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import { niceScale } from '../utils/chartData';
import { pressedIndex } from './pressPosition';

export interface LineSeries {
  /** Null leaves a gap, for days that have not happened or do not exist. */
  values: (number | null)[];
  color: string;
  /** Context lines are drawn thinner, behind the main one. */
  muted?: boolean;
}

interface LineChartProps {
  width: number;
  height: number;
  series: LineSeries[];
  labels: string[];
  selected: number;
  onSelect: (index: number) => void;
  formatTick: (value: number) => string;
  accessibilityLabel: string;
}

const PADDING = { top: 12, right: 14, bottom: 24, left: 44 };

/** Tap anywhere to pick the nearest point. The caller shows its values as text. */
export function LineChart({
  width,
  height,
  series,
  labels,
  selected,
  onSelect,
  formatTick,
  accessibilityLabel,
}: LineChartProps) {
  const { colors } = useTheme();
  const innerW = width - PADDING.left - PADDING.right;
  const innerH = height - PADDING.top - PADDING.bottom;
  const n = labels.length;
  const { min, max, ticks } = niceScale(
    series.flatMap((s) => s.values.filter((v): v is number => v !== null)),
  );
  const x = (i: number) => PADDING.left + (n <= 1 ? innerW / 2 : (i * innerW) / (n - 1));
  const y = (v: number) => PADDING.top + innerH - ((v - min) / (max - min)) * innerH;

  const path = (values: (number | null)[]) => {
    let drawing = false;
    return values
      .map((v, i) => {
        if (v === null) {
          drawing = false;
          return '';
        }
        const command = drawing ? 'L' : 'M';
        drawing = true;
        return `${command}${x(i)},${y(v)}`;
      })
      .join(' ');
  };

  const labelStep = Math.max(1, Math.ceil((n - 1) / 4));
  const ordered = [...series].sort((a, b) => Number(b.muted ?? false) - Number(a.muted ?? false));

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="adjustable"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        const by = nativeEvent.actionName === 'increment' ? 1 : -1;
        onSelect(Math.min(n - 1, Math.max(0, selected + by)));
      }}
      onPress={(event) => {
        const index = pressedIndex(event, PADDING.left, innerW / Math.max(1, n - 1), n, 'nearest');
        if (index !== null) onSelect(index);
      }}
    >
      <Svg width={width} height={height} pointerEvents="none">
        {ticks.map((tick) => (
          <G key={tick}>
            <Line
              x1={PADDING.left}
              x2={width - PADDING.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke={tick === 0 ? colors.stone400 : colors.hairline}
              strokeWidth={tick === 0 ? 0.75 : 1}
            />
            <SvgText
              x={PADDING.left - 6}
              y={y(tick) + 3}
              fontSize={10}
              fontFamily={fonts.body}
              fill={colors.stone500}
              textAnchor="end"
            >
              {formatTick(tick)}
            </SvgText>
          </G>
        ))}
        <Line
          x1={x(selected)}
          x2={x(selected)}
          y1={PADDING.top}
          y2={PADDING.top + innerH}
          stroke={colors.stone400}
          strokeWidth={1}
        />
        {ordered.map((s, i) => (
          <Path
            key={i}
            d={path(s.values)}
            stroke={s.color}
            strokeWidth={s.muted ? 1.5 : 2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
          />
        ))}
        {ordered.map((s, i) => {
          const value = s.values[selected];
          return value === null || value === undefined ? null : (
            <Circle
              key={i}
              cx={x(selected)}
              cy={y(value)}
              r={4.5}
              fill={s.color}
              stroke={colors.cream}
              strokeWidth={2}
            />
          );
        })}
        {labels.map((label, i) =>
          i % labelStep === 0 ? (
            <SvgText
              key={i}
              x={x(i)}
              y={height - 6}
              fontSize={10}
              fontFamily={fonts.body}
              fill={colors.stone500}
              textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
            >
              {label}
            </SvgText>
          ) : null,
        )}
      </Svg>
    </Pressable>
  );
}
