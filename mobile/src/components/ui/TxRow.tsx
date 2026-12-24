import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ArrowLeftRight, Pencil, Trash2, Repeat, X } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';
import type { Transaction, CustomCategory, TransactionEditHistory } from '../../types';
import { colorFor, fonts } from '../../theme';
import { useBudget } from '../../context/BudgetContext';
import { detailFacts, listDetails } from '../../utils/entryDetails';
import { CategoryBadge } from '../CategoryBadge';
import {
  formatDisplayDate,
  getNextOccurrenceDate,
  getRecurringDescription,
  parseISODate,
} from '../../utils/recurring';
import { createLookStyles } from '../../lookStyles';

interface TxRowProps {
  t: Transaction;
  isLast: boolean;
  customCategories: CustomCategory[];
  onEdit?: (t: Transaction) => void;
  /** Off where the list already has a heading for each day. */
  showDate?: boolean;
}

const SWIPE_OPEN = 86;
const SWIPE_TRIGGER = 38;
const FLICK_VELOCITY = 0.45;

export function TxRow({ t, isLast, customCategories, onEdit, showDate = true }: TxRowProps) {
  const { colors, look } = useTheme();
  const classic = look === 'classic';
  const {
    removeTransaction,
    formatMoneyForLedger,
    maskAccountNumber,
    transactionEditHistory,
    ledgers,
  } = useBudget();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [showDetails, setShowDetails] = useState(false);
  // `translateX` is the source of truth for the row's horizontal offset. During a
  // drag we accumulate the delta via `Animated.event` (no JS setValue per move).
  // On release we flatten the offset and animate to the snap target.
  const translateX = useRef(new Animated.Value(0)).current;
  const offsetRef = useRef(0);

  const isIncome = t.type === 'income';
  const isTransfer = Boolean(t.transferPairId);
  const accent = isTransfer ? colors.rust : colorFor(t.category, customCategories);
  const ledger = ledgers.find((item) => item.id === t.ledgerId);
  const counterpartLedger = ledgers.find(
    (item) => item.id === t.transferCounterpartLedgerId,
  );
  const maskedAccountNumber = maskAccountNumber(ledger?.accountNumber);
  const transferTitle = isTransfer
    ? t.transferDirection === 'out'
      ? `Transfer to ${counterpartLedger?.name ?? 'account'}`
      : `Transfer from ${counterpartLedger?.name ?? 'account'}`
    : t.description;
  const transferMeta = isTransfer
    ? `${ledger?.name ?? 'Cash'} ${
        t.transferDirection === 'out' ? 'to' : 'from'
      } ${counterpartLedger?.name ?? 'another account'}`
    : [t.category === t.description ? '' : t.category, ledger?.name ?? 'Cash'].filter(Boolean).join(' · ');
  const rowMeta = showDate ? `${transferMeta} · ${formatShortDate(t.date).replace(' ', '\u00a0')}` : transferMeta;
  const edits = useMemo(
    () => transactionEditHistory.filter((edit) => edit.transactionId === t.id),
    [transactionEditHistory, t.id],
  );

  // Clamp at the edges via interpolation rather than per-frame Math.min/max calls.
  const clampedTranslate = translateX.interpolate({
    inputRange: [-SWIPE_OPEN, 0, SWIPE_OPEN],
    outputRange: [-SWIPE_OPEN, 0, SWIPE_OPEN],
    extrapolate: 'clamp',
  });

  const settleTo = (value: number) => {
    offsetRef.current = value;
    Animated.spring(translateX, {
      toValue: value,
      useNativeDriver: false,
      friction: 14,
      tension: 70,
      overshootClamping: true,
      restSpeedThreshold: 0.5,
      restDisplacementThreshold: 0.5,
    }).start();
  };

  const closeSwipe = () => settleTo(0);

  const handleEdit = () => {
    closeSwipe();
    onEdit?.(t);
  };

  const handleDelete = () => {
    closeSwipe();
    removeTransaction(t.id);
  };

  const panResponder = useRef(
    PanResponder.create({
      // Don't claim on touch start — let the surrounding ScrollView and the inner
      // Pressable handle taps. Only claim once the gesture is clearly horizontal.
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 2,
      onPanResponderGrant: () => {
        translateX.stopAnimation((value) => {
          offsetRef.current = value;
          // Move the current value into the offset and reset the value to 0 so the
          // upcoming event-driven dx accumulates cleanly without re-reading state.
          translateX.setOffset(value);
          translateX.setValue(0);
        });
      },
      onPanResponderMove: Animated.event(
        [null, { dx: translateX }],
        { useNativeDriver: false },
      ),
      onPanResponderRelease: (_, gesture) => {
        translateX.flattenOffset();
        const next = offsetRef.current + gesture.dx;
        const vx = gesture.vx;
        let target = 0;
        if ((next > SWIPE_TRIGGER || vx > FLICK_VELOCITY) && onEdit) {
          target = SWIPE_OPEN;
        } else if (next < -SWIPE_TRIGGER || vx < -FLICK_VELOCITY) {
          target = -SWIPE_OPEN;
        }
        settleTo(target);
      },
      onPanResponderTerminate: () => {
        translateX.flattenOffset();
        settleTo(0);
      },
    }),
  ).current;

  const handleRowPress = () => {
    if (offsetRef.current !== 0) {
      closeSwipe();
      return;
    }
    setShowDetails(true);
  };

  return (
    <>
      <View style={[styles.swipeFrame, !isLast && styles.txRowBorder]}>
        <View style={styles.swipeActions}>
          <Pressable
            onPress={handleEdit}
            disabled={!onEdit}
            style={[styles.swipeAction, styles.editAction, !onEdit && styles.disabledAction]}
            accessibilityLabel={`Edit ${t.description}`}
          >
            <Pencil size={18} color={colors.paper} />
            <Text style={styles.actionLabel}>Edit</Text>
          </Pressable>
          <Pressable
            onPress={handleDelete}
            style={[styles.swipeAction, styles.deleteAction]}
            accessibilityLabel={`Delete ${t.description}`}
          >
            <Trash2 size={20} color={colors.paper} />
          </Pressable>
        </View>

        <Animated.View
          {...panResponder.panHandlers}
          style={[styles.animatedRow, { transform: [{ translateX: clampedTranslate }] }]}
        >
          <Pressable
            onPress={handleRowPress}
            style={({ pressed }) => [styles.txRow, classic && styles.classicRow, pressed && { opacity: 0.88 }]}
          >
            {classic ? (
              <View style={[styles.classicDot, { backgroundColor: `${accent}20` }]}>
                {isTransfer ? (
                  <ArrowLeftRight size={15} color={accent} />
                ) : (
                  <View style={[styles.txDotInner, { backgroundColor: accent }]} />
                )}
              </View>
            ) : isTransfer ? (
              <View style={styles.transferBadge}>
                <ArrowLeftRight size={18} color={colors.stone500} />
              </View>
            ) : (
              <CategoryBadge category={t.category} customCategories={customCategories} name={t.description} />
            )}

            <View style={styles.txMain}>
              <View style={styles.txTitleRow}>
                <Text style={[styles.txDescription, classic && styles.classicDescription]} numberOfLines={2}>
                  {transferTitle}
                </Text>
                {t.recurring && <Repeat size={11} color={colors.stone400} />}
              </View>
              <Text style={[styles.txMeta, classic && styles.classicMeta]} numberOfLines={2}>
                {rowMeta}
              </Text>
            </View>

            <View style={styles.txSide}>
              <Text
                style={[
                  styles.txAmount,
                  classic && styles.classicAmount,
                  {
                    // A transfer is neither earned nor spent.
                    color: isTransfer
                      ? colors.stone500
                      : isIncome
                      ? colors.moss
                      : colors.ink,
                  },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
              >
                {isIncome ? '+' : '-'}
                {formatMoneyForLedger(t.amount, t.ledgerId)}
              </Text>
            </View>
          </Pressable>
        </Animated.View>
      </View>

      <TransactionDetailsModal
        visible={showDetails}
        transaction={t}
        edits={edits}
        accent={accent}
        ledgerName={ledger?.name ?? 'Cash'}
        ledgerCurrency={ledger?.currencyCode ?? 'USD'}
        counterpartLedgerName={counterpartLedger?.name}
        maskedAccountNumber={maskedAccountNumber}
        onClose={() => setShowDetails(false)}
        onEdit={onEdit ? handleEdit : undefined}
        formatMoney={(value) => formatMoneyForLedger(value, t.ledgerId)}
      />
    </>
  );
}

function formatShortDate(iso: string) {
  return parseISODate(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatLongDate(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatAuditChange(edit: TransactionEditHistory, formatMoney: (n: number) => string) {
  const changes: string[] = [];
  if (edit.before.amount !== edit.after.amount) {
    changes.push(`${formatMoney(edit.before.amount)} to ${formatMoney(edit.after.amount)}`);
  }
  if (edit.before.type !== edit.after.type) {
    changes.push(`${edit.before.type} to ${edit.after.type}`);
  }
  if (edit.before.category !== edit.after.category) {
    changes.push(`${edit.before.category} to ${edit.after.category}`);
  }
  if (edit.before.recurring !== edit.after.recurring) {
    changes.push(edit.after.recurring ? 'marked recurring' : 'removed recurring');
  }
  if (
    JSON.stringify(edit.before.recurringSchedule ?? null) !==
    JSON.stringify(edit.after.recurringSchedule ?? null)
  ) {
    changes.push('updated schedule');
  }
  if (edit.before.date !== edit.after.date) {
    changes.push(`${formatShortDate(edit.before.date)} to ${formatShortDate(edit.after.date)}`);
  }
  return changes.length > 0 ? changes.join(' - ') : 'Details changed';
}

function formatDelta(value: number, formatMoney: (n: number) => string) {
  if (value === 0) return formatMoney(0);
  return `${value > 0 ? '+' : '-'}${formatMoney(Math.abs(value))}`;
}

function TransactionDetailsModal({
  visible,
  transaction,
  edits,
  accent,
  ledgerName,
  ledgerCurrency,
  counterpartLedgerName,
  maskedAccountNumber,
  onClose,
  onEdit,
  formatMoney,
}: {
  visible: boolean;
  transaction: Transaction;
  edits: TransactionEditHistory[];
  accent: string;
  ledgerName: string;
  ledgerCurrency: string;
  counterpartLedgerName?: string;
  maskedAccountNumber: string;
  onClose: () => void;
  onEdit?: () => void;
  formatMoney: (n: number) => string;
}) {
  const { colors, look } = useTheme();
  const modern = look === 'modern';
  const { customCategories, transactions } = useBudget();
  const [showPhoto, setShowPhoto] = useState(false);
  const facts = visible ? detailFacts(transaction, transactions, formatMoney) : [];
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isIncome = transaction.type === 'income';
  const isTransfer = Boolean(transaction.transferPairId);
  const recurringLabel = transaction.recurring ? getRecurringDescription(transaction) : 'No';
  const nextDueDate = transaction.recurring ? getNextOccurrenceDate(transaction) : null;
  const transferTitle = isTransfer
    ? transaction.transferDirection === 'out'
      ? `Transfer to ${counterpartLedgerName ?? 'account'}`
      : `Transfer from ${counterpartLedgerName ?? 'account'}`
    : transaction.description;
  const transferMeta = isTransfer
    ? `${ledgerName} ${
        transaction.transferDirection === 'out' ? 'to' : 'from'
      } ${counterpartLedgerName ?? 'another account'} - ${formatShortDate(transaction.date)}`
    : `${transaction.category} - ${ledgerName} - ${formatShortDate(transaction.date)}`;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <Pressable style={styles.modalBackdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>
              {isTransfer ? 'Transfer' : modern ? 'Entry' : 'Transaction'}
            </Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close transaction details">
              <X size={20} color={colors.stone500} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetScroll}
          >
            <View style={styles.detailHero}>
              {modern && !isTransfer ? (
                <CategoryBadge category={transaction.category} customCategories={customCategories} name={transaction.description} size={46} />
              ) : (
              <View style={[styles.detailDot, { backgroundColor: `${accent}22` }]}>
                {isTransfer ? (
                  <ArrowLeftRight size={17} color={accent} />
                ) : (
                  <View style={[styles.txDotInner, { backgroundColor: accent }]} />
                )}
              </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.detailTitle}>{transferTitle}</Text>
                <Text style={styles.detailMeta}>{transferMeta}</Text>
              </View>
              <Text style={[styles.detailAmount, { color: isIncome ? colors.moss : colors.clay }]}>
                {isIncome ? '+' : '-'}
                {formatMoney(transaction.amount)}
              </Text>
            </View>

            <View style={[styles.detailGrid, modern && styles.detailList]}>
              <DetailItem label="Type" value={isTransfer ? 'transfer' : transaction.type} />
              {isTransfer ? (
                <DetailItem
                  label="Direction"
                  value={transaction.transferDirection === 'out' ? 'sent' : 'received'}
                />
              ) : (
                <DetailItem label="Recurring" value={recurringLabel} />
              )}
              {!isTransfer && nextDueDate ? (
                <DetailItem label="Next due" value={formatDisplayDate(nextDueDate)} />
              ) : null}
              <DetailItem label="Account" value={ledgerName} />
              {isTransfer && counterpartLedgerName ? (
                <DetailItem label="Counterparty" value={counterpartLedgerName} />
              ) : null}
              <DetailItem label="Currency" value={ledgerCurrency} />
              {maskedAccountNumber ? (
                <DetailItem label="Number" value={maskedAccountNumber} />
              ) : null}
              <DetailItem label="Date" value={formatShortDate(transaction.date)} />
              {listDetails(transaction).map(({ key, label, value }) => (
                <DetailItem key={key} label={label} value={value} selectable />
              ))}
              {transaction.note ? <DetailItem label="Note" value={transaction.note} selectable /> : null}
            </View>

            {facts.length > 0 ? (
              <View style={styles.facts}>
                {facts.map((fact) => (
                  <Text key={fact} style={styles.fact}>
                    {fact}
                  </Text>
                ))}
              </View>
            ) : null}

            {transaction.receiptUri ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPhoto ? 'Make receipt photo smaller' : 'Make receipt photo bigger'}
                onPress={() => setShowPhoto(!showPhoto)}
              >
                <Image
                  source={{ uri: transaction.receiptUri }}
                  resizeMode={showPhoto ? 'contain' : 'cover'}
                  style={[styles.receipt, showPhoto && styles.receiptBig]}
                />
              </Pressable>
            ) : null}

            {onEdit && (
              <Pressable
                onPress={() => {
                  onClose();
                  onEdit();
                }}
                style={styles.primaryAction}
              >
                <Pencil size={16} color={colors.paper} />
                <Text style={styles.primaryActionLabel}>
                  {isTransfer ? 'Edit transfer' : modern ? 'Edit entry' : 'Edit transaction'}
                </Text>
              </Pressable>
            )}

            <View style={styles.auditSection}>
              <View style={styles.auditHeader}>
                <Text style={styles.auditTitle}>{modern ? 'Changes' : 'Audit Trail'}</Text>
                <Text style={styles.auditCount}>{edits.length} edits</Text>
              </View>

              {edits.length === 0 ? (
                <View style={styles.auditEmpty}>
                  <Text style={styles.auditEmptyText}>{modern ? 'Not edited since it was added.' : 'No edits recorded for this transaction.'}</Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {edits.map((edit) => (
                    <View key={edit.id} style={styles.auditCard}>
                      <Text style={styles.auditDate}>{formatLongDate(edit.editedAt)}</Text>
                      <Text style={styles.auditBody}>
                        {formatAuditChange(edit, formatMoney)}
                      </Text>
                      <Text style={styles.auditDelta}>
                        Projection impact: {formatDelta(edit.projectionMonthlyDelta, formatMoney)} monthly
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function DetailItem({ label, value, selectable }: { label: string; value: string; selectable?: boolean }) {
  const { colors, look } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={look === 'modern' ? styles.detailLine : styles.detailItem}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, look === 'modern' && styles.detailLineValue, selectable && styles.asTyped]} numberOfLines={selectable ? undefined : 2} selectable={selectable}>
        {value}
      </Text>
    </View>
  );
}

const createStyles = (colors: any) =>
  createLookStyles(colors, {
    facts: { gap: 4, padding: 14, borderRadius: 14, backgroundColor: colors.chip },
    fact: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
    receipt: { width: '100%', height: 120, borderRadius: 14, backgroundColor: colors.chip },
    receiptBig: { height: 420 },
    asTyped: { textTransform: 'none' },
    detailList: { flexDirection: 'column', flexWrap: 'nowrap', gap: 0 },
    detailLine: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 20,
      minHeight: 46,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderSoft,
    },
    detailLineValue: { flexShrink: 1, textAlign: 'right', marginTop: 0 },
    classicRow: { alignItems: 'flex-start', paddingVertical: 14 },
    classicDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
    classicDescription: { fontFamily: fonts.display, lineHeight: 19 },
    classicMeta: { fontSize: 11, lineHeight: 16 },
    classicAmount: { fontFamily: fonts.displayLight, fontSize: 17 },
    transferBadge: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.chip,
    },
    swipeFrame: {
      position: 'relative',
      overflow: 'hidden',
    },
    txRowBorder: {
      borderBottomWidth: 1,
      borderBottomColor: colors.borderSoft,
    },
    swipeActions: {
      ...StyleSheet.absoluteFillObject,
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    swipeAction: {
      width: SWIPE_OPEN,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    editAction: { backgroundColor: colors.moss },
    deleteAction: { backgroundColor: colors.clay },
    disabledAction: { opacity: 0.35 },
    actionLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 11,
      color: colors.paper,
    },
    animatedRow: {
      backgroundColor: colors.cream,
    },
    txRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 66,
      paddingVertical: 11,
    },
    txDotInner: { width: 8, height: 8, borderRadius: 4 },
    txMain: {
      flex: 1,
      minWidth: 0,
      paddingRight: 8,
    },
    txTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    txDescription: {
      flexShrink: 1,
      fontFamily: fonts.bodySemibold,
      fontSize: 15,
      lineHeight: 20,
      color: colors.ink,
    },
    txMeta: {
      fontFamily: fonts.body,
      fontSize: 13,
      color: colors.stone500,
      marginTop: 1,
      lineHeight: 18,
    },
    txSide: {
      alignItems: 'flex-end',
      minWidth: 64,
    },
    txAmount: {
      fontFamily: fonts.bodySemibold,
      fontSize: 15,
      textAlign: 'right',
      maxWidth: 116,
    },
    modalRoot: { flex: 1, justifyContent: 'flex-end' },
    modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
    sheet: {
      maxHeight: '86%',
      backgroundColor: colors.cream,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      padding: 24,
      paddingBottom: 36,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      gap: 16,
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 44,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.chip,
      marginTop: -8,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sheetTitle: {
      fontFamily: fonts.displayLight,
      fontSize: 22,
      color: colors.ink,
    },
    sheetScroll: { gap: 18, paddingBottom: 8 },
    detailHero: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 16,
      backgroundColor: colors.paper,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    detailDot: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
    },
    detailTitle: {
      fontFamily: fonts.display,
      fontSize: 17,
      color: colors.ink,
      lineHeight: 22,
    },
    detailMeta: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.stone500,
      marginTop: 2,
    },
    detailAmount: {
      fontFamily: fonts.displayLight,
      fontSize: 18,
      textAlign: 'right',
    },
    detailGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    detailItem: {
      width: '48%',
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      gap: 4,
    },
    detailLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 10,
      textTransform: 'uppercase',
      letterSpacing: 1,
      color: colors.stone500,
    },
    detailValue: {
      fontFamily: fonts.bodyMedium,
      fontSize: 13,
      color: colors.ink,
      textTransform: 'capitalize',
    },
    primaryAction: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 13,
      borderRadius: 999,
      backgroundColor: colors.ink,
    },
    primaryActionLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 14,
      color: colors.paper,
    },
    auditSection: { gap: 12 },
    auditHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
    },
    auditTitle: {
      fontFamily: fonts.displayLight,
      fontSize: 22,
      color: colors.ink,
    },
    auditCount: {
      fontFamily: fonts.bodyMedium,
      fontSize: 10,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: colors.stone500,
    },
    auditEmpty: {
      padding: 18,
      borderRadius: 14,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.borderSoft,
    },
    auditEmptyText: {
      fontFamily: fonts.displayItalic,
      fontSize: 13,
      color: colors.stone500,
      textAlign: 'center',
    },
    auditCard: {
      padding: 14,
      borderRadius: 14,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      gap: 4,
    },
    auditDate: {
      fontFamily: fonts.bodyMedium,
      fontSize: 11,
      color: colors.stone500,
    },
    auditBody: {
      fontFamily: fonts.body,
      fontSize: 13,
      color: colors.ink,
      lineHeight: 18,
    },
    auditDelta: {
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.stone500,
    },
  });
