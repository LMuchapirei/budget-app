import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';
import { fonts } from '../../theme';
import { createLookStyles } from '../../lookStyles';

interface MonthlySummaryProps {
  eyebrow: string;
  netLabel: string;
  netValue: string;
  netRaw: number;
  /** Money, not a percentage: a percentage makes no sense across zero. */
  netChange: number | null;
  comparedWith: string;
  income: number;
  incomeDeltaPct?: number | null;
  expenses: number;
  expensesDeltaPct?: number | null;
  savingsRatePct?: number | null;
  prevSavingsRatePct?: number | null;
  formatMoney: (n: number) => string;
  onPress?: () => void;
}

function formatPct(value: number | null | undefined, unit: string) {
  if (value === undefined || value === null || !Number.isFinite(value)) return null;
  if (Math.abs(value) < 0.5) return `~0${unit}`;
  return `${value > 0 ? '+' : ''}${Math.round(value)}${unit}`;
}

function deltaTone(value: number | null | undefined, kind: 'positive' | 'negative') {
  // For income/savings: up is good (moss). For expenses: up is bad (clay).
  if (value === undefined || value === null || !Number.isFinite(value)) return 'neutral' as const;
  if (Math.abs(value) < 0.5) return 'neutral' as const;
  const isUp = value > 0;
  if (kind === 'positive') return isUp ? ('good' as const) : ('bad' as const);
  return isUp ? ('bad' as const) : ('good' as const);
}

export function MonthlySummary({
  eyebrow,
  netLabel,
  netValue,
  netRaw,
  netChange,
  comparedWith,
  income,
  incomeDeltaPct,
  expenses,
  expensesDeltaPct,
  savingsRatePct,
  prevSavingsRatePct,
  formatMoney,
  onPress,
}: MonthlySummaryProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const netSign = netRaw < 0 ? '-' : '';
  const netColor = netRaw >= 0 ? colors.ink : colors.clay;

  const savingsDelta =
    // Points only mean something between two months that both saved.
    savingsRatePct != null &&
    prevSavingsRatePct != null &&
    savingsRatePct >= 0 &&
    prevSavingsRatePct >= 0
      ? savingsRatePct - prevSavingsRatePct
      : null;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.card, pressed && onPress ? { opacity: 0.92 } : null]}
    >
      <View style={styles.headRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.eyebrow}>{eyebrow}</Text>
          <Text style={styles.netLabel}>{netLabel}</Text>
        </View>
      </View>

      <View style={styles.netRow}>
        <Text style={[styles.netValue, { color: netColor }]} numberOfLines={1}>
          {netSign}
          {netValue}
        </Text>
        <Text style={styles.netLabel}>
          {netChange === null
            ? `Nothing recorded for ${comparedWith} to compare with`
            : Math.abs(netChange) < 0.005
            ? `Same as ${comparedWith}`
            : `${formatMoney(Math.abs(netChange))} ${netChange > 0 ? 'better' : 'worse'} than ${comparedWith}`}
        </Text>
      </View>

      <View style={styles.metricsRow}>
        <Metric
          label="Income"
          valueText={formatMoney(income)}
          deltaPct={incomeDeltaPct}
          kind="positive"
          accentColor={colors.moss}
        />
        <View style={styles.metricDivider} />
        <Metric
          label="Spent"
          valueText={formatMoney(expenses)}
          deltaPct={expensesDeltaPct}
          kind="negative"
          accentColor={colors.clay}
        />
        <View style={styles.metricDivider} />
        <Metric
          label="Saved"
          valueText={
            savingsRatePct == null ? '—' : savingsRatePct < 0 ? 'None' : `${Math.round(savingsRatePct)}%`
          }
          deltaPct={savingsDelta}
          unit=" pts"
          kind="positive"
          accentColor={colors.rust}
        />
      </View>
    </Pressable>
  );
}

function Metric({
  label,
  valueText,
  deltaPct,
  kind,
  accentColor,
  unit,
}: {
  label: string;
  valueText: string;
  deltaPct?: number | null;
  unit?: string;
  kind: 'positive' | 'negative';
  accentColor: string;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.metricCol}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, { color: accentColor }]} numberOfLines={1}>
        {valueText}
      </Text>
      <DeltaBadge value={deltaPct} kind={kind} unit={unit} compact />
    </View>
  );
}

function DeltaBadge({
  value,
  kind,
  compact,
  unit = '%',
}: {
  unit?: string;
  value?: number | null;
  kind: 'positive' | 'negative';
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const tone = deltaTone(value, kind);
  const formatted = formatPct(value, unit);
  const tint =
    tone === 'good' ? colors.moss : tone === 'bad' ? colors.clay : colors.stone500;

  if (!formatted) return null;

  const Arrow = (value ?? 0) > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <View
      style={[
        styles.deltaBadge,
        compact && styles.deltaBadgeCompact,
        { borderColor: tint },
      ]}
    >
      <Arrow size={compact ? 9 : 11} color={tint} />
      <Text style={[styles.deltaText, { color: tint }]}>{formatted}</Text>
    </View>
  );
}

const createStyles = (colors: any) =>
  createLookStyles(colors, {
    card: {
      backgroundColor: colors.cream,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 18,
      gap: 12,
    },
    headRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
    },
    eyebrow: {
      fontFamily: fonts.bodyMedium,
      fontSize: 10,
      letterSpacing: 1.5,
      textTransform: 'uppercase',
      color: colors.stone500,
    },
    netLabel: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.stone500,
      marginTop: 4,
    },
    netRow: {
      marginTop: -4,
    },
    netValue: {
      fontFamily: fonts.displayLight,
      fontSize: 38,
      letterSpacing: -0.5,
    },
    metricsRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: 8,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.borderSoft,
    },
    metricCol: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    metricDivider: {
      width: StyleSheet.hairlineWidth,
      backgroundColor: colors.borderSoft,
    },
    metricLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 9,
      letterSpacing: 1.2,
      color: colors.stone500,
      textTransform: 'uppercase',
    },
    metricValue: {
      fontFamily: fonts.displayLight,
      fontSize: 18,
    },
    deltaBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      alignSelf: 'flex-start',
    },
    deltaBadgeCompact: {
      paddingHorizontal: 6,
      paddingVertical: 1,
    },
    deltaText: {
      fontFamily: fonts.bodyMedium,
      fontSize: 10,
      letterSpacing: 0.2,
    },
  });
