import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Check, ChevronDown, ChevronUp, X } from 'lucide-react-native';
import { ALL_LEDGER_ID, useBudget } from '../../context/BudgetContext';
import { useLock } from '../../context/LockContext';
import { useTheme } from '../../context/ThemeContext';
import { canReadSms, readRecentSms, requestSmsPermission } from '../../services/smsInbox';
import { canReceiveText } from '../../services/sharedText';
import { CATEGORIES, fonts } from '../../theme';
import type { TxType } from '../../types';
import type { DuplicateReason } from '../../utils/paymentMessages';
import {
  findDuplicate,
  messageKey,
  parsePaymentMessage,
  splitPastedMessages,
  suggestCategory,
  walletCopies,
} from '../../utils/paymentMessages';
import { cleanDetails } from '../../utils/entryDetails';
import { formatDisplayDate, formatISODate } from '../../utils/recurring';
import { createLookStyles } from '../../lookStyles';

interface Candidate {
  importKey: string;
  type: TxType;
  amount: number;
  currencyCode?: string;
  description: string;
  category: string;
  date: string;
  ledgerId?: string;
  selected: boolean;
  duplicate: DuplicateReason;
  details?: Record<string, string>;
  message: string;
  sender?: string;
}

const PERIODS = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];

interface ImportPaymentsSheetProps {
  visible: boolean;
  /** Text sent from another app, read as soon as the sheet opens. */
  sharedText?: string | null;
  onClose: () => void;
}

export function ImportPaymentsSheet({ visible, sharedText, onClose }: ImportPaymentsSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { withoutLocking } = useLock();
  const {
    transactions,
    activeLedgers,
    activeLedgerId,
    customCategories,
    addTransactions,
    formatMoneyForLedger,
  } = useBudget();

  const [items, setItems] = useState<Candidate[] | null>(null);
  const [pasted, setPasted] = useState('');
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setItems(null);
    setPasted('');
    setNotice(null);
    setBlocked(false);
    setExpanded(null);
    if (sharedText) {
      setPasted(sharedText);
      readText(sharedText);
    }
    // Only when the sheet opens or new text arrives.
  }, [visible, sharedText]);

  const ledgerFor = (currencyCode?: string) => {
    const preferred =
      activeLedgers.find((l) => l.id === activeLedgerId && activeLedgerId !== ALL_LEDGER_ID) ??
      activeLedgers.find((l) => l.isDefault) ??
      activeLedgers[0];
    if (!currencyCode || preferred?.currencyCode === currencyCode) return preferred?.id;
    return activeLedgers.find((l) => l.currencyCode === currencyCode)?.id;
  };

  const toCandidates = (messages: { body: string; sender?: string; receivedAt?: number }[]) => {
    const today = formatISODate(new Date());
    const seen = new Set<string>();
    const found: Candidate[] = [];
    for (const { body, sender, receivedAt } of messages) {
      const payment = parsePaymentMessage(body, today);
      const importKey = messageKey(body, receivedAt);
      if (!payment || seen.has(importKey)) continue;
      seen.add(importKey);
      // When an SMS arrived is more reliable than a date inside its text.
      const date = receivedAt ? formatISODate(new Date(receivedAt)) : payment.date ?? today;
      const ledgerId = ledgerFor(payment.currencyCode);
      const duplicate = findDuplicate({ ...payment, date, importKey, ledgerId }, transactions);
      found.push({
        ...payment,
        importKey,
        date,
        ledgerId,
        duplicate,
        category: suggestCategory(payment, transactions),
        selected: Boolean(ledgerId) && !duplicate,
        message: body,
        sender,
      });
    }
    const repeats = walletCopies(found);
    for (const candidate of found) {
      if (candidate.duplicate || !repeats.has(candidate)) continue;
      candidate.duplicate = 'similar';
      candidate.selected = false;
    }
    return found;
  };

  const readSms = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const permission = await withoutLocking(requestSmsPermission);
      setBlocked(permission === 'blocked');
      if (permission !== 'granted') {
        setNotice(
          permission === 'blocked'
            ? 'SMS access is turned off for Homwe. Turn it on in phone settings, or paste a message below.'
            : 'Without SMS access you can still paste a message below.',
        );
        return;
      }
      const messages = await readRecentSms(days);
      const found = toCandidates(messages);
      if (found.length === 0) {
        setNotice(`No payments found in ${messages.length} messages from the last ${days} days.`);
      } else {
        setItems(found);
      }
    } catch {
      setNotice('Your messages could not be read. You can paste a message below instead.');
    } finally {
      setBusy(false);
    }
  };

  const readText = (text: string) => {
    const messages = splitPastedMessages(text, formatISODate(new Date()));
    const found = toCandidates(messages.map((body) => ({ body })));
    if (found.length === 0) {
      setNotice(
        'No completed payment found in that text. Include the whole message, with the amount and what it was for.',
      );
      return;
    }
    setItems(found);
    if (found.length === 1) setExpanded(found[0].importKey);
  };

  const update = (key: string, change: Partial<Candidate>) =>
    setItems((list) => list?.map((c) => (c.importKey === key ? { ...c, ...change } : c)) ?? null);

  const ready = items?.filter((c) => c.selected && c.ledgerId && c.description.trim()) ?? [];

  const save = () => {
    addTransactions(
      ready.map(({ type, amount, description, category, date, ledgerId, importKey, details }) => ({
        type,
        amount,
        description: description.trim(),
        category,
        date,
        ledgerId,
        importKey,
        recurring: false,
        details: details && cleanDetails({ type, description, category }, details),
      })),
    );
    onClose();
  };

  const categoriesFor = (type: TxType) => [
    ...CATEGORIES[type],
    ...customCategories.filter((c) => c.type === type).map((c) => c.title),
  ];

  const chip = (key: string, label: string, active: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && { backgroundColor: colors.ink }]}
    >
      <Text style={[styles.chipLabel, { color: active ? colors.paper : colors.inkSoft }]}>{label}</Text>
    </Pressable>
  );

  const button = (label: string, onPress: () => void, disabled = false, quiet = false) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, quiet && { backgroundColor: colors.chip }, disabled && { opacity: 0.4 }]}
    >
      <Text style={[styles.buttonLabel, quiet && { color: colors.inkSoft }]}>{label}</Text>
    </Pressable>
  );

  const renderSource = () => (
    <>
      {notice ? (
        <Text style={styles.notice} accessibilityLiveRegion="polite">
          {notice}
        </Text>
      ) : null}
      {blocked ? button('Open phone settings', () => Linking.openSettings(), false, true) : null}
      {canReadSms ? (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>From your SMS messages</Text>
          <Text style={styles.copy}>
            Homwe looks through your received SMS messages for payments, only when you tap the
            button. This happens on your phone. Messages are never uploaded, saved or shared, and
            nothing is added until you confirm it.
          </Text>
          <View style={styles.chips}>
            {PERIODS.map((p) => chip(p.label, p.label, p.days === days, () => setDays(p.days)))}
          </View>
          {busy ? <ActivityIndicator color={colors.rust} /> : button('Find payments in my SMS', readSms)}
        </View>
      ) : null}
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Paste a message</Text>
        <Text style={styles.copy}>
          Copy a payment SMS or email and paste it here. For several, leave an empty line between
          them.
          {canReceiveText
            ? ' Quicker: in your email or messages app, select the text, then tap Share or the menu and choose Homwe.'
            : ''}
        </Text>
        <TextInput
          value={pasted}
          onChangeText={(text) => {
            setPasted(text);
            setNotice(null);
          }}
          multiline
          placeholder="Press and hold here to paste"
          placeholderTextColor={colors.stone400}
          accessibilityLabel="Payment message"
          style={styles.paste}
        />
        {button('Read message', () => readText(pasted), !pasted.trim(), canReadSms)}
      </View>
    </>
  );

  const renderItem = (item: Candidate) => {
    const open = expanded === item.importKey;
    const Icon = open ? ChevronUp : ChevronDown;
    const ledger = activeLedgers.find((l) => l.id === item.ledgerId);
    const warning = !ledger
      ? `You have no ${item.currencyCode} account. Add one, then import again.`
      : item.duplicate === 'imported'
      ? 'Already added from this message'
      : item.duplicate === 'similar'
      ? 'You may have this already: same amount, about the same day'
      : null;
    const choices = activeLedgers.filter((l) => !item.currencyCode || l.currencyCode === item.currencyCode);
    return (
      <View key={item.importKey} style={styles.panel}>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.selected, disabled: !ledger }}
            accessibilityLabel={`Add ${item.description}`}
            disabled={!ledger}
            hitSlop={12}
            onPress={() => update(item.importKey, { selected: !item.selected })}
            style={[
              styles.tick,
              item.selected && { backgroundColor: colors.ink, borderColor: colors.ink },
              !ledger && { opacity: 0.3 },
            ]}
          >
            {item.selected ? <Check size={14} color={colors.paper} /> : null}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            onPress={() => setExpanded(open ? null : item.importKey)}
            style={[styles.row, { flex: 1 }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>
                {item.description || 'No description'}
              </Text>
              <Text style={styles.copy} numberOfLines={1}>
                {formatDisplayDate(item.date)} · {item.category}
              </Text>
            </View>
            <Text style={styles.name}>
              {item.type === 'income' ? '+' : '-'}
              {ledger
                ? formatMoneyForLedger(item.amount, ledger.id)
                : `${item.currencyCode} ${item.amount.toFixed(2)}`}
            </Text>
            <Icon size={16} color={colors.stone500} />
          </Pressable>
        </View>
        {warning ? <Text style={styles.warning}>{warning}</Text> : null}
        {open ? (
          <View style={{ gap: 12 }}>
            <TextInput
              value={item.description}
              onChangeText={(description) => update(item.importKey, { description })}
              accessibilityLabel="Description"
              maxLength={80}
              style={styles.input}
            />
            <View style={styles.chips}>
              {(['expense', 'income'] as const).map((type) =>
                chip(type, type === 'expense' ? 'Money out' : 'Money in', item.type === type, () =>
                  update(item.importKey, {
                    type,
                    category: item.type === type ? item.category : type === 'income' ? 'Other Income' : 'Other',
                  }),
                ),
              )}
            </View>
            <Text style={styles.label}>Category</Text>
            <View style={styles.chips}>
              {categoriesFor(item.type).map((c) =>
                chip(c, c, item.category === c, () => update(item.importKey, { category: c })),
              )}
            </View>
            {choices.length > 1 ? (
              <>
                <Text style={styles.label}>Account</Text>
                <View style={styles.chips}>
                  {choices.map((l) =>
                    chip(l.id, l.name, item.ledgerId === l.id, () => update(item.importKey, { ledgerId: l.id })),
                  )}
                </View>
              </>
            ) : null}
            <Text style={styles.label}>Message{item.sender ? ` from ${item.sender}` : ''}</Text>
            <Text style={styles.copy} selectable>
              {item.message.length > 1500 ? `${item.message.slice(0, 1500)}…` : item.message}
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalRoot}
      >
        <Pressable style={styles.modalBackdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{items ? 'Check before adding' : 'Import payments'}</Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close">
              <X size={20} color={colors.stone500} />
            </Pressable>
          </View>
          <ScrollView
            key={items ? 'review' : 'source'}
            contentContainerStyle={{ gap: 14, paddingBottom: 8 }}
            keyboardShouldPersistTaps="handled"
          >
            {items ? items.map(renderItem) : renderSource()}
          </ScrollView>
          {items ? (
            <View style={{ gap: 10 }}>
              {button(
                ready.length === 0
                  ? 'Tick a payment to add it'
                  : `Add ${ready.length} ${ready.length === 1 ? 'payment' : 'payments'}`,
                save,
                ready.length === 0,
              )}
              {button('Back', () => setItems(null), false, true)}
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: any) =>
  createLookStyles(colors, {
    modalRoot: { flex: 1, justifyContent: 'flex-end' },
    modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
    sheet: {
      backgroundColor: colors.cream,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      padding: 24,
      paddingBottom: 32,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      gap: 18,
      maxHeight: '92%',
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 44,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.chip,
      marginTop: -8,
    },
    sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    sheetTitle: { fontFamily: fonts.displayLight, fontSize: 22, color: colors.ink },
    panel: {
      gap: 10,
      padding: 14,
      borderRadius: 16,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    panelTitle: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
    copy: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.stone500 },
    notice: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 19, color: colors.clay },
    warning: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 17, color: colors.clay },
    label: {
      fontFamily: fonts.bodyMedium,
      fontSize: 10,
      letterSpacing: 1.5,
      textTransform: 'uppercase',
      color: colors.stone500,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    name: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
    tick: {
      width: 24,
      height: 24,
      borderRadius: 7,
      borderWidth: 1.5,
      borderColor: colors.stone400,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.chip },
    chipLabel: { fontFamily: fonts.bodyMedium, fontSize: 12 },
    paste: {
      minHeight: 110,
      maxHeight: 200,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      backgroundColor: colors.cream,
      fontFamily: fonts.body,
      fontSize: 14,
      color: colors.ink,
      textAlignVertical: 'top',
    },
    input: {
      fontFamily: fonts.body,
      fontSize: 15,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderSoft,
      color: colors.ink,
    },
    button: { backgroundColor: colors.ink, paddingVertical: 14, borderRadius: 999, alignItems: 'center' },
    buttonLabel: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.paper },
  });
