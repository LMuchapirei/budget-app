import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ArrowLeftRight, MessageSquareText, Pencil, RotateCcw, X } from 'lucide-react-native';
import { ALL_LEDGER_ID, useBudget } from '../../context/BudgetContext';
import { useTheme } from '../../context/ThemeContext';
import { colorFor, fonts } from '../../theme';
import type { Transaction, TxType } from '../../types';
import { parseAmount, plainAmount, quickAmounts, quickItems, recentEntries } from '../../utils/quickItems';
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
  const inputRef = useRef<TextInput>(null);
  const savedRef = useRef(false);

  useEffect(() => {
    // Android ignores a focus request made before the sheet is on screen.
    const timer = setTimeout(() => inputRef.current?.focus(), 220);
    return () => clearTimeout(timer);
  }, []);

  const items = useMemo(() => quickItems(transactions, type, formatISODate(new Date())), [transactions, type]);
  const recent = useMemo(
    () => recentEntries(transactions.filter((t) => activeLedgers.some((l) => l.id === t.ledgerId)), type),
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

  const changeAmount = (text: string) => {
    setAmount(text);
    setNeedsAmount(false);
  };

  const save = (entry: Pick<Transaction, 'amount' | 'description' | 'category' | 'ledgerId'>) => {
    if (savedRef.current || !entry.ledgerId) return;
    savedRef.current = true;
    Keyboard.dismiss();
    onSaved(addTransaction({ ...entry, type, date: formatISODate(new Date()), recurring: false }));
  };

  const saveItem = (name: string, category: string, ledgerId?: string) => {
    const value = parseAmount(amount);
    if (value === null) {
      setNeedsAmount(true);
      inputRef.current?.focus();
      return;
    }
    save({ amount: value, description: name, category, ledgerId: ledgerFor(ledgerId)?.id });
  };

  const openForm = () => {
    const value = parseAmount(amount);
    onOpenForm({ type, amount: value === null ? undefined : String(value), ledgerId: ledger?.id });
  };

  return (
    <KeyboardAvoidingView
      // Android resizes the modal for the keyboard by itself.
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.root}
    >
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

        <View style={[styles.amountRow, needsAmount && { borderBottomColor: colors.clay }]}>
          <Text style={styles.amountSign}>{ledger?.currencySymbol ?? '$'}</Text>
          <TextInput
            ref={inputRef}
            accessibilityLabel="Amount"
            value={amount}
            onChangeText={changeAmount}
            placeholder="0.00"
            placeholderTextColor={colors.stone400}
            keyboardType="decimal-pad"
            style={styles.amountInput}
          />
        </View>
        <AmountDial
          // Starts over on the usual amount when the choices change.
          key={`${type}-${currencyCode}`}
          amounts={amounts}
          startAt={usual}
          value={parseAmount(amount)}
          symbol={ledger?.currencySymbol ?? '$'}
          onChange={(value) => changeAmount(plainAmount(value))}
        />
        <Text style={[styles.hint, needsAmount && { color: colors.clay }]} accessibilityLiveRegion="polite">
          {needsAmount ? 'Type the amount first.' : 'Then tap what it was for. That saves it.'}
        </Text>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="always"
        >
          {activeLedgers.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={styles.accounts}
            >
              {activeLedgers.map((l) => {
                const active = l.id === ledger?.id;
                return (
                  <Pressable
                    key={l.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setPickedLedgerId(l.id)}
                    style={[styles.account, active && { borderColor: colors.rust, backgroundColor: colors.chip }]}
                  >
                    <Text style={[styles.accountLabel, active && { color: colors.ink }]}>{l.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <View style={styles.items}>
            {items.map((item) => {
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
            <Pressable
              accessibilityRole="button"
              onPress={openForm}
              style={({ pressed }) => [styles.item, styles.itemOther, pressed && { opacity: 0.7 }]}
            >
              <Pencil size={13} color={colors.rust} />
              <Text style={[styles.itemName, { color: colors.rust }]}>Something else</Text>
            </Pressable>
          </View>

          {recent.length > 0 && amount === '' ? (
            <View style={styles.recent}>
              <Text style={styles.recentTitle}>Same as last time</Text>
              {recent.map((t) => (
                <Pressable
                  key={t.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Save again: ${t.description}, ${formatMoneyForLedger(t.amount, t.ledgerId)}`}
                  onPress={() =>
                    save({ amount: t.amount, description: t.description, category: t.category, ledgerId: t.ledgerId })
                  }
                  style={({ pressed }) => [styles.recentRow, pressed && { opacity: 0.7 }]}
                >
                  <RotateCcw size={14} color={colors.stone500} />
                  <Text style={styles.recentName} numberOfLines={1}>
                    {t.description}
                  </Text>
                  <Text style={styles.recentAmount}>{formatMoneyForLedger(t.amount, t.ledgerId)}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.links}>
            <Pressable accessibilityRole="button" onPress={onTransfer} style={styles.link}>
              <ArrowLeftRight size={14} color={colors.stone500} />
              <Text style={styles.linkLabel}>Move between accounts</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onImport} style={styles.link}>
              <MessageSquareText size={14} color={colors.stone500} />
              <Text style={styles.linkLabel}>Import payments</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
    sheet: {
      maxHeight: '92%',
      flexShrink: 1,
      backgroundColor: colors.cream,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      paddingTop: 18,
      paddingHorizontal: 20,
    },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    typeRow: { flexDirection: 'row', backgroundColor: colors.chip, borderRadius: 999, padding: 3 },
    typeButton: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
    typeLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.inkSoft },
    amountRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 16,
      paddingBottom: 6,
      borderBottomWidth: 1.5,
      borderBottomColor: colors.rust,
    },
    // Same size as the number, so the two line up on every phone.
    amountSign: { fontFamily: fonts.displayLight, fontSize: 40, color: colors.stone500 },
    amountInput: {
      flex: 1,
      minWidth: 0,
      padding: 0,
      // The line below marks the field, so browsers need not draw a box around it.
      ...(Platform.OS === 'web' ? { outlineStyle: 'none' as 'solid' } : null),
      fontFamily: fonts.displayLight,
      fontSize: 40,
      color: colors.ink,
    },
    hint: { fontFamily: fonts.body, fontSize: 13, color: colors.stone500, marginTop: 10, marginBottom: 14 },
    scroll: { flexGrow: 0, flexShrink: 1 },
    scrollContent: { gap: 16, paddingBottom: 32 },
    accounts: { gap: 8 },
    account: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    accountLabel: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.stone500 },
    items: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      maxWidth: '100%',
      paddingHorizontal: 14,
      borderRadius: 14,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    itemOther: { borderStyle: 'dashed' },
    itemCopy: { flexShrink: 1 },
    itemName: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
    itemMeta: { fontFamily: fonts.body, fontSize: 11, color: colors.stone500 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    recent: { gap: 2 },
    recentTitle: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.stone500, marginBottom: 4 },
    recentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
    recentName: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 14, color: colors.ink },
    recentAmount: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
    links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
    link: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
    linkLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.stone500 },
  });
