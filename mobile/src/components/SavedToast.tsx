import React, { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useBudget } from '../context/BudgetContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import type { Transaction } from '../types';

const VISIBLE_MS = 7000;

interface SavedToastProps {
  transaction: Transaction;
  /** Distance from the bottom, to clear the add button. */
  bottom: number;
  onEdit: () => void;
  onDone: () => void;
}

/** Confirms a one-tap save, and is the way back from a wrong tap. */
export function SavedToast({ transaction, bottom, onEdit, onDone }: SavedToastProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { formatMoneyForLedger, ledgers, removeTransaction } = useBudget();
  const account = ledgers.find((l) => l.id === transaction.ledgerId)?.name;

  useEffect(() => {
    const timer = setTimeout(onDone, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [transaction.id]);

  return (
    <View style={[styles.toast, { bottom }]} accessibilityLiveRegion="polite">
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={1}>
          {formatMoneyForLedger(transaction.amount, transaction.ledgerId)} {transaction.description}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          Saved{account ? ` to ${account}` : ''}
        </Text>
      </View>
      <Pressable accessibilityRole="button" onPress={onEdit} hitSlop={6} style={styles.action}>
        <Text style={styles.actionLabel}>Edit</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          removeTransaction(transaction.id);
          onDone();
        }}
        hitSlop={6}
        style={styles.action}
      >
        <Text style={styles.actionLabel}>Undo</Text>
      </Pressable>
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    toast: {
      position: 'absolute',
      left: 16,
      right: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingLeft: 18,
      paddingRight: 8,
      paddingVertical: 8,
      borderRadius: 18,
      backgroundColor: colors.ink,
    },
    copy: { flex: 1, minWidth: 0 },
    title: { fontFamily: fonts.bodySemibold, fontSize: 14, color: colors.paper },
    meta: { fontFamily: fonts.body, fontSize: 12, color: colors.paper, opacity: 0.75, marginTop: 1 },
    action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
    actionLabel: { fontFamily: fonts.bodySemibold, fontSize: 14, color: colors.paper, textDecorationLine: 'underline' },
  });
