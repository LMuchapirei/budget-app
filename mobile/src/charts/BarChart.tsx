import { Pressable } from 'react-native';
import Svg, { G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import { niceScale } from '../utils/chartData';
import { pressedIndex } from './pressPosition';

interface BarDatum {
  label: string;
  income: number;
  expenses: number;
}

interface BarChartProps {
  width: number;
  height: number;
  data: BarDatum[];
  selected: number;
  onSelect: (index: number) => void;
  formatTick: (value: number) => string;
  accessibilityLabel: string;
}

const PADDING = { top: 12, right: 8, bottom: 24, left: 44 };

/**
 * Income is hollow and spending solid, because the theme's green and red look
 * alike to people with red-green colour blindness.
 */
export function BarChart({
  width,
  height,
  data,
  selected,
  onSelect,
  formatTick,
  accessibilityLabel,
}: BarChartProps) {
  const { colors } = useTheme();
  const innerW = width - PADDING.left - PADDING.right;
  const innerH = height - PADDING.top - PADDING.bottom;
  const { max, ticks } = niceScale(data.flatMap((d) => [d.income, d.expenses]));
  const groupW = innerW / Math.max(1, data.length);
  const barW = Math.min(20, (groupW - 12) / 2);
  const y = (v: number) => PADDING.top + innerH - (v / max) * innerH;

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="adjustable"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        const by = nativeEvent.actionName === 'increment' ? 1 : -1;
        onSelect(Math.min(data.length - 1, Math.max(0, selected + by)));
      }}
      onPress={(event) => {
        const index = pressedIndex(event, PADDING.left, groupW, data.length, 'within');
        if (index !== null) onSelect(index);
      }}
    >
      <Svg width={width} height={height} pointerEvents="none">
        <Rect
          x={PADDING.left + selected * groupW}
          y={PADDING.top - 6}
          width={groupW}
          height={innerH + 6}
          rx={8}
          fill={colors.chip}
          opacity={0.7}
        />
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
        {data.map((d, i) => {
          const middle = PADDING.left + (i + 0.5) * groupW;
          return (
            <G key={i}>
              {d.income > 0 ? (
                <Rect
                  x={middle - barW - 1}
                  y={y(d.income) + 0.75}
                  width={barW - 1}
                  height={Math.max(0, PADDING.top + innerH - y(d.income) - 0.75)}
                  rx={3}
                  fill={colors.moss}
                  fillOpacity={0.15}
                  stroke={colors.moss}
                  strokeWidth={1.5}
                />
              ) : null}
              {d.expenses > 0 ? (
                <Rect
                  x={middle + 2}
                  y={y(d.expenses)}
                  width={barW - 1}
                  height={PADDING.top + innerH - y(d.expenses)}
                  rx={3}
                  fill={colors.clay}
                />
              ) : null}
              <SvgText
                x={middle}
                y={height - 6}
                fontSize={10}
                fontFamily={i === selected ? fonts.bodySemibold : fonts.body}
                fill={i === selected ? colors.ink : colors.stone500}
                textAnchor="middle"
              >
                {d.label}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </Pressable>
  );
}
