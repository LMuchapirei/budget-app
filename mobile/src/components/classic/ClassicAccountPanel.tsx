import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Archive, CreditCard, Pencil, Plus } from 'lucide-react-native';
import { ALL_LEDGER_ID, useBudget } from '../../context/BudgetContext';
import { useTheme } from '../../context/ThemeContext';
import { fonts } from '../../theme';
import type { AccountStripProps } from '../AccountStrip';
import { useAccountTotals } from '../useAccountTotals';

export function ClassicAccountPanel({
  allBalance,
  note,
  onEdit,
  onAdd,
  archivedCount,
  onOpenArchived,
}: AccountStripProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { activeLedger, activeLedgerId, activeLedgers, formatActiveMoney, maskAccountNumber, setActiveLedger } =
    useBudget();
  const totals = useAccountTotals();
  const balance = activeLedger ? totals.balance : allBalance;
  const maskedAccountNumber = activeLedger ? maskAccountNumber(activeLedger.accountNumber) : '';

  return (
    <View style={styles.ledgerPanel}>
      <View style={styles.ledgerPanelHead}>
        <View style={styles.ledgerTitleGroup}>
          <Text style={styles.ledgerEyebrow}>
            {activeLedger ? 'Account' : 'Overview'}
          </Text>
          <Text style={styles.ledgerTitle}>
            {activeLedger?.name ?? 'All Accounts'}
          </Text>
          {activeLedger ? (
            <Text style={styles.ledgerAccountMeta}>
              {activeLedger.currencyCode} {maskedAccountNumber ? `- ${maskedAccountNumber}` : ''}
            </Text>
          ) : (
            <Text style={styles.ledgerAccountMeta}>{note}</Text>
          )}
        </View>
        {activeLedger ? (
          <Pressable
            onPress={() => onEdit(activeLedger)}
            style={styles.ledgerIcon}
            hitSlop={6}
            accessibilityLabel="Edit account"
          >
            <Pencil size={18} color={colors.rust} />
          </Pressable>
        ) : (
          <View style={styles.ledgerIcon}>
            <CreditCard size={20} color={colors.rust} />
          </View>
        )}
      </View>

      <View style={styles.ledgerBalanceRow}>
        <View>
          <Text style={styles.ledgerMetricLabel}>Balance</Text>
          <Text
            style={[
              styles.ledgerBalance,
              { color: balance >= 0 ? colors.ink : colors.clay },
            ]}
          >
            {balance < 0 ? '-' : ''}
            {formatActiveMoney(balance)}
          </Text>
        </View>
        <View style={styles.ledgerPair}>
          <View>
            <Text style={styles.ledgerMetricLabel}>Income</Text>
            <Text style={[styles.ledgerMetric, { color: colors.moss }]}>
              {formatActiveMoney(totals.income)}
            </Text>
          </View>
          <View>
            <Text style={styles.ledgerMetricLabel}>Expenses</Text>
            <Text style={[styles.ledgerMetric, { color: colors.clay }]}>
              {formatActiveMoney(totals.expenses)}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.ledgerChips}
      >
        <LedgerChip
          label="All Accounts"
          active={activeLedgerId === ALL_LEDGER_ID}
          onPress={() => setActiveLedger(ALL_LEDGER_ID)}
        />
        {activeLedgers.map((ledger) => (
          <LedgerChip
            key={ledger.id}
            label={ledger.name}
            active={activeLedgerId === ledger.id}
            color={ledger.color}
            onPress={() => setActiveLedger(ledger.id)}
            onLongPress={() => onEdit(ledger)}
          />
        ))}
        <Pressable
          onPress={onAdd}
          style={styles.addLedgerChip}
        >
          <Plus size={14} color={colors.rust} />
          <Text style={styles.addLedgerLabel}>Account</Text>
        </Pressable>
        {archivedCount > 0 ? (
          <Pressable
            onPress={onOpenArchived}
            style={styles.archivedChip}
          >
            <Archive size={13} color={colors.stone500} />
            <Text style={styles.archivedChipLabel}>
              {archivedCount} archived
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

function LedgerChip({
  label,
  active,
  color,
  onPress,
  onLongPress,
}: {
  label: string;
  active: boolean;
  color?: string;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={[styles.ledgerChip, active && { backgroundColor: colors.ink }]}
    >
      <View
        style={[
          styles.ledgerChipDot,
          { backgroundColor: active ? colors.paper : color ?? colors.rust },
        ]}
      />
      <Text style={[styles.ledgerChipLabel, active && { color: colors.paper }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    ledgerPanel: {
      backgroundColor: colors.cream,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      padding: 18,
      gap: 18,
    },
    ledgerPanelHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    ledgerTitleGroup: {
      flex: 1,
      minWidth: 0,
    },
    ledgerEyebrow: {
      fontFamily: fonts.bodyMedium,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: 'uppercase',
      color: colors.stone500,
    },
    ledgerTitle: {
      fontFamily: fonts.displayLight,
      fontSize: 28,
      color: colors.ink,
      marginTop: 2,
    },
    ledgerAccountMeta: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.stone500,
      marginTop: 3,
    },
    ledgerIcon: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.chip,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ledgerBalanceRow: {
      gap: 16,
    },
    ledgerMetricLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 10,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: colors.stone500,
      marginBottom: 4,
    },
    ledgerBalance: {
      fontFamily: fonts.displayLight,
      fontSize: 34,
    },
    ledgerPair: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 16,
    },
    ledgerMetric: {
      fontFamily: fonts.displayLight,
      fontSize: 20,
    },
    ledgerChips: {
      gap: 8,
      paddingRight: 8,
    },
    ledgerChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.chip,
    },
    ledgerChipDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    ledgerChipLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      color: colors.inkSoft,
    },
    addLedgerChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      borderStyle: 'dashed',
    },
    addLedgerLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      color: colors.rust,
    },
    archivedChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.chip,
    },
    archivedChipLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      color: colors.stone500,
    },
  });
