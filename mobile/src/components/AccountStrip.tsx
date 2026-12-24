import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Archive, Pencil, Plus } from 'lucide-react-native';
import { ALL_LEDGER_ID, useBudget } from '../context/BudgetContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import type { LedgerAccount } from '../types';

export interface AccountStripProps {
  allBalance: number;
  /** How the total was converted, or what is missing from it. */
  note: string;
  onEdit: (ledger: LedgerAccount) => void;
  onAdd: () => void;
  archivedCount: number;
  onOpenArchived: () => void;
}

/** Every account with its balance. Choosing one narrows Home and Reports to it. */
export function AccountStrip({ allBalance, note, onEdit, onAdd, archivedCount, onOpenArchived }: AccountStripProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { activeLedger, activeLedgerId, activeLedgers, formatMoneyForLedger, formatReportingMoney, ledgerBalance, setActiveLedger } =
    useBudget();
  const sign = (value: number) => (value < 0 ? '-' : '');

  const card = (id: string, name: string, value: number, money: string, color?: string, ledger?: LedgerAccount) => {
    const active = activeLedgerId === id;
    return (
      <Pressable
        key={id}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={`${name}, ${sign(value)}${money}`}
        accessibilityHint={ledger ? 'Hold to edit' : undefined}
        onPress={() => setActiveLedger(id)}
        onLongPress={ledger ? () => onEdit(ledger) : undefined}
        style={[styles.card, active && { borderColor: colors.rust, borderWidth: 2, padding: 13 }]}
      >
        <View style={styles.nameRow}>
          {color ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
        </View>
        <Text style={[styles.money, value < 0 && { color: colors.clay }]} numberOfLines={1}>
          {sign(value)}
          {money}
        </Text>
      </Pressable>
    );
  };

  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.title}>Accounts</Text>
        {activeLedger ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Edit ${activeLedger.name}`}
            onPress={() => onEdit(activeLedger)}
            style={styles.headAction}
          >
            <Pencil size={14} color={colors.rust} />
            <Text style={styles.headActionLabel}>Edit</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.strip}
        contentContainerStyle={styles.stripContent}
      >
        {card(ALL_LEDGER_ID, 'All accounts', allBalance, formatReportingMoney(Math.abs(allBalance)))}
        {activeLedgers.map((l) => {
          const balance = ledgerBalance(l.id);
          return card(l.id, l.name, balance, formatMoneyForLedger(Math.abs(balance), l.id), l.color, l);
        })}
        <Pressable accessibilityRole="button" onPress={onAdd} style={[styles.card, styles.quiet]}>
          <Plus size={18} color={colors.rust} />
          <Text style={[styles.name, { color: colors.rust }]}>Add account</Text>
        </Pressable>
        {archivedCount > 0 ? (
          <Pressable accessibilityRole="button" onPress={onOpenArchived} style={[styles.card, styles.quiet]}>
            <Archive size={18} color={colors.stone500} />
            <Text style={styles.name}>{archivedCount} archived</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
    title: { fontFamily: fonts.bodySemibold, fontSize: 16, color: colors.ink },
    headAction: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingLeft: 16 },
    headActionLabel: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.rust },
    strip: { marginHorizontal: -24 },
    stripContent: { gap: 10, paddingHorizontal: 24 },
    card: {
      minWidth: 128,
      maxWidth: 190,
      padding: 14,
      gap: 6,
      borderRadius: 18,
      backgroundColor: colors.cream,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    quiet: { borderStyle: 'dashed', backgroundColor: colors.paper, justifyContent: 'center' },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    name: { flexShrink: 1, fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.inkSoft },
    money: { fontFamily: fonts.display, fontSize: 19, color: colors.ink },
    note: { fontFamily: fonts.body, fontSize: 12, color: colors.stone500, marginTop: 10 },
  });
