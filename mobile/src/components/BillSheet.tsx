import React, { useMemo, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  CalendarDays,
  CheckCircle2,
  Paperclip,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useBudget } from '../context/BudgetContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import type { ScheduledOccurrence } from '../types';
import { lastingDetails, listDetails } from '../utils/entryDetails';
import { formatDisplayDate, getFrequencyLabel, normalizeRecurringSchedule } from '../utils/recurring';
import { SheetModal } from './ui/SheetModal';

export type BillAction = 'settle' | 'settleWithDetails' | 'postpone' | 'skip' | 'proof' | 'reopen';

interface BillSheetProps {
  occurrence: ScheduledOccurrence | null;
  settled: boolean;
  proofCount: number;
  onAction: (action: BillAction) => void;
  onClose: () => void;
}

/** Everything else that can be done with one bill. */
export function BillSheet({ occurrence, settled, proofCount, onAction, onClose }: BillSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { formatMoneyForLedger, transactions } = useBudget();
  // The last bill stays while its sheet slides away.
  const shown = useRef(occurrence);
  if (occurrence) shown.current = occurrence;
  if (!shown.current) return null;
  const o = shown.current;
  const income = o.type === 'income';
  const schedule = normalizeRecurringSchedule(o.source);
  // The account or meter number is what people need while paying.
  const numbers = listDetails({ ...o.source, details: lastingDetails(o.source, transactions) });
  const closed = settled || o.status === 'skipped';
  // One that adds itself would come straight back, and a first payment is the saved entry.
  const canReopen =
    o.status === 'skipped' ||
    o.status === 'postponed' ||
    (o.recordStatus === 'confirmed' && schedule?.postMode !== 'auto' && o.confirmedTransactionId !== o.source.id);

  const actions: { id: BillAction; label: string; Icon: LucideIcon; show: boolean }[] = [
    { id: 'settleWithDetails', label: 'Different amount, date or account', Icon: SlidersHorizontal, show: !closed },
    { id: 'postpone', label: 'Postpone', Icon: CalendarDays, show: !closed },
    { id: 'skip', label: 'Skip this one', Icon: SkipForward, show: !closed },
    {
      id: 'proof',
      label: proofCount > 0 ? `View proof of payment (${proofCount})` : 'Add proof of payment',
      Icon: Paperclip,
      show: true,
    },
    {
      id: 'reopen',
      label: o.status === 'postponed' ? 'Back to its usual date' : o.status === 'skipped' ? 'Undo skip' : `Not ${income ? 'received' : 'paid'} after all`,
      Icon: RotateCcw,
      show: canReopen,
    },
  ];

  return (
    <SheetModal visible={Boolean(occurrence)} onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>{o.source.description}</Text>
              <Text style={styles.meta}>
                {[o.source.category, o.ledgerName ?? 'Account missing', getFrequencyLabel(schedule)].join(' · ')}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <X size={20} color={colors.stone500} />
            </Pressable>
          </View>
          <Text style={styles.amount}>{formatMoneyForLedger(o.amount, o.source.ledgerId)}</Text>
          <Text style={styles.meta}>
            {o.status === 'skipped' ? 'Skipped, was due' : settled ? (income ? 'Received, due' : 'Paid, due') : 'Due'}{' '}
            {formatDisplayDate(closed ? o.originalDueDate : o.dueDate)}
          </Text>
          {numbers.map(({ key, label, value }) => (
            <Text key={key} selectable style={styles.number}>
              {label}: {value}
            </Text>
          ))}
          {closed ? null : (
            <Pressable
              accessibilityRole="button"
              onPress={() => onAction('settle')}
              style={({ pressed }) => [styles.main, pressed && { opacity: 0.85 }]}
            >
              <CheckCircle2 size={18} color={colors.paper} />
              <Text style={styles.mainLabel}>Mark as {income ? 'received' : 'paid'}</Text>
            </Pressable>
          )}
          <View style={{ marginTop: 8 }}>
            {actions
              .filter((action) => action.show)
              .map(({ id, label, Icon }) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  onPress={() => onAction(id)}
                  style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
                >
                  <Icon size={19} color={colors.rust} />
                  <Text style={styles.actionLabel}>{label}</Text>
                </Pressable>
              ))}
          </View>
        </View>
      </View>
    </SheetModal>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFillObject },
    sheet: {
      padding: 24,
      paddingBottom: 32,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      backgroundColor: colors.cream,
    },
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    title: { fontFamily: fonts.bodySemibold, fontSize: 18, color: colors.ink },
    meta: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.stone500 },
    amount: { fontFamily: fonts.display, fontSize: 38, color: colors.ink, marginTop: 14 },
    number: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink, marginTop: 8 },
    main: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      height: 54,
      marginTop: 18,
      borderRadius: 27,
      backgroundColor: colors.moss,
    },
    mainLabel: { fontFamily: fonts.bodySemibold, fontSize: 16, color: colors.paper },
    action: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50 },
    actionLabel: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  });
