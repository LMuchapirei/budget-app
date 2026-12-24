import React, { useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ArrowLeftRight, ChevronDown, Delete, MessageSquareText, Pencil, RotateCcw, X } from 'lucide-react-native';
import { ALL_LEDGER_ID, useBudget } from '../../context/BudgetContext';
import { useTheme } from '../../context/ThemeContext';
import { colorFor, fonts } from '../../theme';
import type { Transaction, TxType } from '../../types';
import {
  PAD_KEYS,
  groupDigits,
  parseAmount,
  plainAmount,
  pressKey,
  quickAmounts,
  quickItems,
  recentEntries,
  type PadKey,
} from '../../utils/quickItems';
import { cleanDetails, lastingDetails } from '../../utils/entryDetails';
import { formatISODate } from '../../utils/recurring';
import { AmountDial } from './AmountDial';

/** What was typed so far, carried over to the full form. */
export interface EntryDraft {
  type: TxType;
  amount?: string;
  ledgerId?: string;
}

interface QuickAddSheetProps {
  visible: boolean;
  initialType: TxType;
  onClose: () => void;
  onSaved: (id: string) => void;
  onOpenForm: (draft: EntryDraft) => void;
  onTransfer: () => void;
  onImport: () => void;
}

export function QuickAddSheet(props: QuickAddSheetProps) {
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      {props.visible ? <QuickAdd {...props} /> : null}
    </Modal>
  );
}

function QuickAdd({ initialType, onClose, onSaved, onOpenForm, onTransfer, onImport }: QuickAddSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { transactions, activeLedgers, activeLedgerId, customCategories, addTransaction, formatMoneyForLedger } =
    useBudget();

  const [type, setType] = useState<TxType>(initialType);
  const [amount, setAmount] = useState('');
  const [needsAmount, setNeedsAmount] = useState(false);
  const [pickedLedgerId, setPickedLedgerId] = useState<string | null>(null);
  const [choosingAccount, setChoosingAccount] = useState(false);
  const savedRef = useRef(false);
  // A quick amount is replaced, not added to, by the next digit.
  const replaceNext = useRef(false);

  const items = useMemo(() => quickItems(transactions, type, formatISODate(new Date())), [transactions, type]);
  const recent = useMemo(
    () => recentEntries(transactions.filter((t) => activeLedgers.some((l) => l.id === t.ledgerId)), type, 6),
    [transactions, activeLedgers, type],
  );

  const lastUsedId = recentEntries(transactions, type, 1)[0]?.ledgerId;
  const ledger =
    [pickedLedgerId, activeLedgerId === ALL_LEDGER_ID ? null : activeLedgerId, lastUsedId]
      .map((id) => activeLedgers.find((l) => l.id === id))
      .find(Boolean) ?? activeLedgers[0];

  /** An item goes to the account it was last saved to, unless that changes what the amount means. */
  const ledgerFor = (ledgerId?: string) => {
    if (pickedLedgerId || activeLedgerId !== ALL_LEDGER_ID) return ledger;
    const own = activeLedgers.find((l) => l.id === ledgerId);
    return own && own.currencyCode === ledger?.currencyCode ? own : ledger;
  };

  const currencyCode = ledger?.currencyCode ?? 'USD';
  const { amounts, usual } = useMemo(
    () =>
      quickAmounts(transactions, type, currencyCode, (id) => activeLedgers.find((l) => l.id === id)?.currencyCode),
    [transactions, type, currencyCode, activeLedgers],
  );

  const pickAmount = (value: number) => {
    replaceNext.current = true;
    setAmount(plainAmount(value));
    setNeedsAmount(false);
  };

  const press = (padKey: PadKey) => {
    const startOver = replaceNext.current && padKey !== 'back';
    replaceNext.current = false;
    setAmount((current) => pressKey(startOver ? '' : current, padKey));
    setNeedsAmount(false);
  };

  const save = (entry: Pick<Transaction, 'amount' | 'description' | 'category' | 'ledgerId'>) => {
    if (savedRef.current || !entry.ledgerId) return;
    savedRef.current = true;
    // The meter or member number comes along by itself.
    const details = cleanDetails({ ...entry, type }, lastingDetails({ ...entry, type }, transactions));
    onSaved(addTransaction({ ...entry, type, details, date: formatISODate(new Date()), recurring: false }));
  };

  const saveItem = (name: string, category: string, ledgerId?: string) => {
    const value = parseAmount(amount);
    if (value === null) {
      setNeedsAmount(true);
      return;
    }
    save({ amount: value, description: name, category, ledgerId: ledgerFor(ledgerId)?.id });
  };

  const openForm = () => {
    const value = parseAmount(amount);
    onOpenForm({ type, amount: value === null ? undefined : String(value), ledgerId: ledger?.id });
  };

  const symbol = ledger?.currencySymbol ?? '$';
  const repeating = amount === '' && recent.length > 0;

  return (
    <View style={styles.root}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <View style={styles.head}>
          <View style={styles.typeRow}>
            {(['expense', 'income'] as TxType[]).map((option) => (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityState={{ selected: type === option }}
                onPress={() => setType(option)}
                style={[styles.typeButton, type === option && { backgroundColor: colors.ink }]}
              >
                <Text style={[styles.typeLabel, type === option && { color: colors.paper }]}>
                  {option === 'expense' ? 'Spent' : 'Received'}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
            <X size={20} color={colors.stone500} />
          </Pressable>
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} bounces={false}>
          <Text
            testID="quick-amount"
            accessibilityLabel={amount ? `Amount ${symbol}${amount}` : 'No amount yet'}
            accessibilityLiveRegion="polite"
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
            style={[
              styles.amount,
              // Long amounts must always show in full.
              amount.length > 6 && { fontSize: amount.length > 9 ? 34 : 42 },
              amount === '' && { color: colors.stone400 },
            ]}
          >
            <Text style={styles.amountSign}>{symbol} </Text>
            {amount === '' ? '0' : groupDigits(amount)}
          </Text>

          {activeLedgers.length > 1 ? (
            choosingAccount ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.edgeToEdge}
                contentContainerStyle={styles.accounts}
              >
                {activeLedgers.map((l) => (
                  <Pressable
                    key={l.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: l.id === ledger?.id }}
                    onPress={() => {
                      setPickedLedgerId(l.id);
                      setChoosingAccount(false);
                    }}
                    style={[styles.account, l.id === ledger?.id && { borderColor: colors.rust }]}
                  >
                    <Text style={styles.accountLabel}>{l.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Account: ${ledger?.name}. Change`}
                hitSlop={6}
                onPress={() => setChoosingAccount(true)}
                style={[styles.account, styles.accountPicked]}
              >
                <Text style={styles.accountLabel}>{ledger?.name}</Text>
                <ChevronDown size={14} color={colors.stone500} />
              </Pressable>
            )
          ) : null}

          <AmountDial
            // Starts over on the usual amount when the choices change.
            key={`${type}-${currencyCode}`}
            amounts={amounts}
            startAt={usual}
            value={parseAmount(amount)}
            symbol={symbol}
            onChange={pickAmount}
          />

          <Text style={[styles.hint, needsAmount && { color: colors.clay }]} accessibilityLiveRegion="polite">
            {needsAmount ? 'Enter an amount first' : repeating ? 'Same as last time' : 'Tap what it was for to save'}
          </Text>
          <ScrollView
            // Back to the first item when the row switches between the two lists.
            key={`${type}-${repeating}`}
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.edgeToEdge}
            contentContainerStyle={styles.items}
          >
            {repeating
              ? recent.map((t) => (
                  <Pressable
                    key={t.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Save again: ${t.description}, ${formatMoneyForLedger(t.amount, t.ledgerId)}`}
                    onPress={() =>
                      save({ amount: t.amount, description: t.description, category: t.category, ledgerId: t.ledgerId })
                    }
                    style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}
                  >
                    <RotateCcw size={13} color={colors.stone500} />
                    <View style={styles.itemCopy}>
                      <Text style={styles.itemName} numberOfLines={1}>
                        {t.description}
                      </Text>
                      <Text style={styles.itemMeta}>{formatMoneyForLedger(t.amount, t.ledgerId)}</Text>
                    </View>
                  </Pressable>
                ))
              : items.map((item) => {
                  const target = ledgerFor(item.ledgerId);
                  return (
                    <Pressable
                      key={item.name}
                      accessibilityRole="button"
                      accessibilityLabel={`Save as ${item.name}, ${target?.name ?? ''}`}
                      onPress={() => saveItem(item.name, item.category, item.ledgerId)}
                      style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}
                    >
                      <View style={[styles.dot, { backgroundColor: colorFor(item.category, customCategories) }]} />
                      <View style={styles.itemCopy}>
                        <Text style={styles.itemName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        {target && target.id !== ledger?.id ? (
                          <Text style={styles.itemMeta} numberOfLines={1}>
                            {target.name}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
          </ScrollView>

          <View style={styles.pad}>
            {PAD_KEYS.map((padKey) => (
              <Pressable
                key={padKey}
                accessibilityRole="button"
                accessibilityLabel={padKey === 'back' ? 'Delete' : padKey === '.' ? 'Point' : padKey}
                onPress={() => press(padKey)}
                onLongPress={padKey === 'back' ? () => setAmount('') : undefined}
                style={({ pressed }) => [styles.padKey, pressed && { backgroundColor: colors.chip }]}
              >
                {padKey === 'back' ? (
                  <Delete size={22} color={colors.inkSoft} />
                ) : (
                  <Text style={styles.padLabel} maxFontSizeMultiplier={1.2}>
                    {padKey}
                  </Text>
                )}
              </Pressable>
            ))}
          </View>

          <View style={styles.links}>
            {[
              { label: 'Something else', Icon: Pencil, onPress: openForm },
              { label: 'Transfer', Icon: ArrowLeftRight, onPress: onTransfer },
              { label: 'Import', Icon: MessageSquareText, onPress: onImport },
            ].map(({ label, Icon, onPress }) => (
              <Pressable key={label} accessibilityRole="button" onPress={onPress} style={styles.link}>
                <Icon size={14} color={colors.rust} />
                <Text style={styles.linkLabel}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
    sheet: {
      maxHeight: '94%',
      flexShrink: 1,
      backgroundColor: colors.cream,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      paddingTop: 18,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
    },
    typeRow: { flexDirection: 'row', backgroundColor: colors.chip, borderRadius: 999, padding: 3 },
    typeButton: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
    typeLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.inkSoft },
    scroll: { flexGrow: 0, flexShrink: 1 },
    scrollContent: { paddingHorizontal: 20, paddingBottom: 24 },
    amount: {
      marginTop: 14,
      textAlign: 'center',
      fontFamily: fonts.displayLight,
      fontSize: 52,
      lineHeight: 64,
      color: colors.ink,
    },
    amountSign: { color: colors.stone500 },
    // Rows reach the sheet's edges, so it shows that there is more to swipe to.
    edgeToEdge: { marginHorizontal: -20, flexGrow: 0 },
    accounts: { gap: 8, paddingHorizontal: 20 },
    account: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 34,
      paddingHorizontal: 14,
      borderRadius: 17,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    accountPicked: { alignSelf: 'center' },
    accountLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.inkSoft },
    hint: {
      marginTop: 14,
      marginBottom: 8,
      textAlign: 'center',
      fontFamily: fonts.body,
      fontSize: 13,
      color: colors.stone500,
    },
    items: { gap: 8, paddingHorizontal: 20 },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 52,
      maxWidth: 220,
      paddingHorizontal: 16,
      borderRadius: 16,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    itemCopy: { flexShrink: 1 },
    itemName: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
    itemMeta: { fontFamily: fonts.body, fontSize: 11, color: colors.stone500 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    pad: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
    padKey: { width: '33.33%', height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
    padLabel: { fontFamily: fonts.bodyMedium, fontSize: 24, color: colors.ink },
    links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 22, marginTop: 6 },
    link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
    linkLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.rust },
  });
