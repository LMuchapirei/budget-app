import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useBudget } from '../context/BudgetContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import { formatISODate } from '../utils/recurring';
import { DateRangeSheet } from './forms/DateRangeSheet';

const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function isoToDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function isoDate(d: Date) {
  return formatISODate(d);
}

/** Steps through months. Tapping the name opens every other choice of dates. */
export function MonthPicker({ compact }: { compact?: boolean }) {
  const { colors } = useTheme();
  const { dateFilter, setDateFilter } = useBudget();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Prev month: shift the whole range one month back
  const goToPrevMonth = () => {
    const start = isoToDate(dateFilter.startDate);
    start.setMonth(start.getMonth() - 1);
    const newStart = new Date(start.getFullYear(), start.getMonth(), 1);
    const newEnd = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    setDateFilter({ startDate: isoDate(newStart), endDate: isoDate(newEnd) });
  };

  // Next month: shift forward, capped at today
  const goToNextMonth = () => {
    const today = new Date();
    const start = isoToDate(dateFilter.startDate);
    start.setMonth(start.getMonth() + 1);
    if (start > today) return;
    const newStart = new Date(start.getFullYear(), start.getMonth(), 1);
    const newEnd = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    const cappedEnd = newEnd > today ? today : newEnd;
    setDateFilter({ startDate: isoDate(newStart), endDate: isoDate(cappedEnd) });
  };

  const isCurrentMonth = (() => {
    const today = new Date();
    const start = isoToDate(dateFilter.startDate);
    return start.getFullYear() === today.getFullYear() && start.getMonth() === today.getMonth();
  })();

  // Format the date label
  const dateLabel = (() => {
    const s = isoToDate(dateFilter.startDate);
    const e = isoToDate(dateFilter.endDate);
    const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear();
    if (sameMonth) {
      return `${MONTHS_SHORT[s.getMonth()]} ${s.getFullYear()}`;
    }
    return `${MONTHS_SHORT[s.getMonth()]} – ${MONTHS_SHORT[e.getMonth()]} ${e.getFullYear()}`;
  })();

  return (
    <>
      <View style={[styles.dateRow, compact && styles.compactRow]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={goToPrevMonth}
          hitSlop={compact ? 10 : undefined}
          style={compact ? styles.compactArrow : styles.dateArrow}
        >
          <ChevronLeft size={compact ? 14 : 18} color={colors.stone500} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Dates: ${dateLabel}. Change`}
          onPress={() => setShowDatePicker(true)}
          style={compact ? styles.compactLabelWrap : styles.dateLabelWrap}
        >
          <Text numberOfLines={1} style={[styles.dateLabel, compact && styles.compactLabel]}>{dateLabel}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={goToNextMonth}
          hitSlop={compact ? 10 : undefined}
          style={[compact ? styles.compactArrow : styles.dateArrow, isCurrentMonth && { opacity: 0.25 }]}
          disabled={isCurrentMonth}
        >
          <ChevronRight size={compact ? 14 : 18} color={colors.stone500} />
        </Pressable>
      </View>
      <DateRangeSheet
        visible={showDatePicker}
        current={dateFilter}
        onApply={(f) => setDateFilter(f)}
        onClose={() => setShowDatePicker(false)}
      />
    </>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    dateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.cream,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    dateArrow: { width: 48, height: 46, alignItems: 'center', justifyContent: 'center' },
    dateLabelWrap: { flex: 1, height: 46, justifyContent: 'center' },
    dateLabel: {
      fontFamily: fonts.bodySemibold,
      fontSize: 15,
      color: colors.ink,
      textAlign: 'center',
    },
    compactRow: {
      alignSelf: 'flex-start',
      gap: 2,
      backgroundColor: colors.chip,
      borderRadius: 999,
      borderWidth: 0,
      paddingHorizontal: 10,
      paddingVertical: 5,
      marginTop: -4,
    },
    // Used instead of the full-size styles, not on top of them: on a phone, `flex: 1`
    // cannot be undone by a later style, and the label would shrink to nothing.
    compactArrow: { padding: 3 },
    compactLabelWrap: { paddingHorizontal: 6, paddingVertical: 1 },
    compactLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 11,
      letterSpacing: 0.8,
      minWidth: 72,
      color: colors.stone500,
    },
  });
