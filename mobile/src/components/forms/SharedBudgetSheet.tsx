import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { ChevronDown, ChevronUp, X } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';
import { useBudget } from '../../context/BudgetContext';
import type { MemberSpending } from '../../context/BudgetContext';
import { encodeFrames, ShareCodeError } from '../../services/sharedBudgets/codec';
import {
  fileErrorMessage,
  pickUpdateFile,
  sendUpdateFile,
} from '../../services/sharedBudgets/files';
import { LIMITS, monthKey, shiftMonth } from '../../services/sharedBudgets/model';
import type { Budget, Category, SharedBudget, SharedBudgetCore } from '../../types';
import { CATEGORIES, fonts } from '../../theme';
import { currencyOptionFromCode, formatCurrencyAmount } from '../../utils/currency';
import { BudgetScanner } from '../sharing/BudgetScanner';
import { QrFrames } from '../sharing/QrFrames';
import { createLookStyles } from '../../lookStyles';

type Step =
  | { name: 'start' }
  | { name: 'details' }
  | { name: 'show'; frames: string[]; hint: string }
  | { name: 'receive' }
  | { name: 'scan' }
  | { name: 'join'; incoming: SharedBudgetCore; from: 'file' | 'code' }
  | { name: 'result'; title: string; body: string; canReply: boolean };

const TITLES: Record<Step['name'], string> = {
  start: 'Share budget',
  details: 'Shared budget',
  show: 'Show your code',
  receive: 'Join a shared budget',
  scan: 'Scan their code',
  join: 'Join shared budget',
  result: 'Sync',
};

const SHOW_HINT =
  'Ask the other person to tap “Join a shared budget”, then “Scan a QR code”, and point their camera here.';
const OPEN_HINT =
  'They tap the file in the chat and open it with Homwe. If that is not offered, they save the file, tap “Join a shared budget” and choose it there.';
const SEND_LABEL = 'Send on WhatsApp or another app';

function joinNames(names: string[]) {
  return names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function formatUpdated(seconds: number) {
  return new Date(seconds * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface SharedBudgetSheetProps {
  visible: boolean;
  /** The budget to share or manage, or null to receive someone else's. */
  budgetId: string | null;
  /** An update that was opened from another app. */
  incoming?: SharedBudgetCore;
  onClose: () => void;
  onEditBudget: (budget: Budget) => void;
}

export function SharedBudgetSheet({
  visible,
  budgetId,
  incoming: opened,
  onClose,
  onEditBudget,
}: SharedBudgetSheetProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const {
    budgets,
    budgetProgress,
    activeLedgers,
    customCategories,
    shareProfile,
    sharedForBudget,
    startSharing,
    publishSharedBudget,
    receiveSharedBudget,
    joinSharedBudget,
    stopSharing,
    setShareNotes,
    removeSharedMember,
    allowSharedMember,
    sharedSpending,
    formatReportingMoney,
  } = useBudget();

  const [step, setStep] = useState<Step>({ name: 'receive' });
  // Scanning can lead to a different budget from the one the sheet opened with.
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [notes, setNotes] = useState(false);
  const [category, setCategory] = useState<Category>('Food');
  const [ledgerId, setLedgerId] = useState<string | undefined>(undefined);
  const [lastMonth, setLastMonth] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const filesBusy = useRef(false);

  useEffect(() => {
    if (!visible) return;
    setCurrentId(budgetId);
    setDisplayName(shareProfile?.name ?? '');
    setNotes(false);
    setLedgerId(undefined);
    setLastMonth(false);
    setExpanded(null);
    if (opened) handleIncoming(opened, 'file');
    else if (!budgetId) setStep({ name: 'receive' });
    else setStep(sharedForBudget(budgetId) ? { name: 'details' } : { name: 'start' });
    // Only when the sheet opens: later changes must not throw away the step.
  }, [visible, budgetId, opened]);

  const expenseCategories = useMemo<Category[]>(
    () => [
      ...CATEGORIES.expense,
      ...customCategories.filter((c) => c.type === 'expense').map((c) => c.title),
    ],
    [customCategories],
  );

  const budget = budgets.find((b) => b.id === currentId);
  const shared = currentId ? sharedForBudget(currentId) : undefined;
  const progress = budgetProgress.find((p) => p.budget.id === currentId);
  const isOwner = Boolean(shared && shared.ownerId === shareProfile?.id);
  const hasName = displayName.trim().length > 0;
  const month = shiftMonth(monthKey(new Date()), lastMonth ? -1 : 0);
  const spending = shared ? sharedSpending(shared.budgetId, month) : [];

  const show = (next: SharedBudget | null, hint = SHOW_HINT) => {
    if (!next) return;
    try {
      setStep({ name: 'show', frames: encodeFrames(next), hint });
    } catch (error) {
      Alert.alert(
        'Could not make a code',
        error instanceof ShareCodeError ? error.message : 'Something went wrong. Try again.',
      );
    }
  };

  const showMine = () => {
    if (currentId) show(publishSharedBudget(currentId));
  };

  /** One file dialog at a time: a second request while one is open fails. */
  const withFiles = async (task: () => Promise<void>) => {
    if (filesBusy.current) return;
    filesBusy.current = true;
    try {
      await task();
    } catch (error) {
      Alert.alert('Can’t use this file', fileErrorMessage(error));
    } finally {
      filesBusy.current = false;
    }
  };

  const send = (next: SharedBudget | null) => {
    if (!next) return;
    const me = next.members.find((m) => m.id === shareProfile?.id)?.name ?? displayName.trim();
    withFiles(() => sendUpdateFile(next, me));
  };

  const sendMine = () => {
    if (currentId) send(publishSharedBudget(currentId));
  };

  const openFile = () =>
    withFiles(async () => {
      const incoming = await pickUpdateFile();
      if (incoming) latestHandler.current(incoming, 'file');
    });

  const handleIncoming = (incoming: SharedBudgetCore, from: 'file' | 'code') => {
    const result = receiveSharedBudget(incoming);
    if (result.status === 'unknown') {
      setCategory(
        expenseCategories.find((c) => c.toLowerCase() === incoming.name.toLowerCase()) ??
          expenseCategories[0],
      );
      setStep({ name: 'join', incoming, from });
      return;
    }
    if (result.status === 'removed') {
      setStep({
        name: 'result',
        title: `You were removed from ${result.name}`,
        body: 'The owner removed you from this shared budget. It is now a personal budget on this phone, and the other members’ figures have been deleted from it.',
        canReply: false,
      });
      return;
    }
    setCurrentId(result.budgetId);
    setStep({
      name: 'result',
      title: result.updated.length > 0 ? `${result.name} is up to date` : 'Nothing new',
      body: `${
        result.updated.length > 0
          ? `New figures from ${joinNames(result.updated)}.`
          : 'You already had everything in that update.'
      } If they do not have your latest spending, send it back.`,
      canReply: true,
    });
  };
  // Picking a file takes a while, so use the handler with current data afterwards.
  const latestHandler = useRef(handleIncoming);
  latestHandler.current = handleIncoming;

  const handleJoin = (incoming: SharedBudgetCore, from: 'file' | 'code') => {
    const joined = joinSharedBudget(incoming, {
      displayName,
      category,
      ledgerId,
      shareNotes: notes,
    });
    if (typeof joined === 'string') {
      Alert.alert('Can’t join this budget', joined);
      return;
    }
    setCurrentId(joined.budgetId);
    if (from === 'file') {
      setStep({
        name: 'result',
        title: `You have joined ${joined.name}`,
        body: 'One more step: send your update back, so your spending counts on their phone too. In a group chat, one message updates everyone.',
        canReply: true,
      });
      return;
    }
    show(
      joined,
      'You have joined. Now ask them to scan this code, so your spending counts on their phone too.',
    );
  };

  const confirmStop = () => {
    if (!shared) return;
    Alert.alert(
      isOwner ? 'Stop sharing?' : 'Leave this budget?',
      'It becomes a personal budget on this phone and the other members’ figures are deleted from it. Copies already on their phones stay there, including your spending so far.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isOwner ? 'Stop sharing' : 'Leave',
          style: 'destructive',
          onPress: () => {
            stopSharing(shared.budgetId);
            onClose();
          },
        },
      ],
    );
  };

  const confirmRemove = (member: MemberSpending) => {
    if (!shared) return;
    Alert.alert(
      `Remove ${member.name}?`,
      'Their spending stops counting here now, and on other phones the next time they sync.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => removeSharedMember(shared.budgetId, member.id),
        },
      ],
    );
  };

  const primary = (label: string, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[styles.submit, disabled && { opacity: 0.4 }]}
    >
      <Text style={styles.submitLabel}>{label}</Text>
    </Pressable>
  );

  const secondary = (label: string, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[styles.secondary, disabled && { opacity: 0.4 }]}
    >
      <Text style={styles.secondaryLabel}>{label}</Text>
    </Pressable>
  );

  const nameField = (
    <View style={{ gap: 6 }}>
      <Text style={styles.fieldLabel}>Your name</Text>
      <TextInput
        value={displayName}
        onChangeText={setDisplayName}
        placeholder="What the others will see"
        placeholderTextColor={colors.stone400}
        maxLength={LIMITS.nameLength}
        autoCapitalize="words"
        style={styles.input}
      />
    </View>
  );

  const notesSwitch = (value: boolean, onChange: (next: boolean) => void) => (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.fieldLabel}>Share descriptions</Text>
        <Text style={styles.copy}>
          {value
            ? 'Others see the date, amount and description of each expense.'
            : 'Others see only the date and amount of each expense.'}
        </Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel="Share descriptions"
        trackColor={{ true: colors.rust, false: colors.chip }}
        thumbColor={colors.cream}
      />
    </View>
  );

  const chip = (key: string, label: string, active: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && { backgroundColor: colors.ink }]}
    >
      <Text style={[styles.chipLabel, { color: active ? colors.paper : colors.inkSoft }]}>
        {label}
      </Text>
    </Pressable>
  );

  const renderStart = () => (
    <>
      <Text style={styles.copy}>
        Share your {budget?.category} budget with people you trust. Everyone’s spending counts
        toward the same cap. You swap updates by message, or by QR code when you are together.
      </Text>
      {nameField}
      {notesSwitch(notes, setNotes)}
      <Text style={styles.copy}>
        Shared: your name, the budget name and cap, and this month’s and last month’s{' '}
        {budget?.category} expenses. Never shared: accounts, balances, or other categories.
        {budget?.carryOver ? ' Carry-over will be turned off for this budget.' : ''}
      </Text>
      {primary(
        SEND_LABEL,
        () => {
          if (!budget) return;
          const started = startSharing(budget.id, displayName, notes);
          if (!started) return;
          setStep({
            name: 'result',
            title: 'Invite created',
            body: `${OPEN_HINT} Then they send their update back, and you open it the same way.`,
            canReply: true,
          });
          send(started);
        },
        !hasName,
      )}
      {secondary(
        'Show QR code',
        () => {
          if (budget) show(startSharing(budget.id, displayName, notes));
        },
        !hasName,
      )}
    </>
  );

  const renderJoin = (incoming: SharedBudgetCore, from: 'file' | 'code') => {
    const owner = incoming.members.find((m) => m.id === incoming.ownerId)?.name;
    const symbol = currencyOptionFromCode(incoming.currencyCode).symbol;
    const replaces = budgets.some((b) => b.category === category && b.ledgerId === ledgerId);
    return (
      <>
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>{incoming.name}</Text>
          <Text style={styles.copy}>
            {formatCurrencyAmount(incoming.cap, symbol)} {incoming.currencyCode} a month
            {owner ? `, set by ${owner}` : ''}
          </Text>
          <Text style={styles.copy}>
            Members: {joinNames(incoming.members.map((m) => m.name)) || 'none yet'}
          </Text>
        </View>
        {nameField}
        <View style={{ gap: 6 }}>
          <Text style={styles.fieldLabel}>Count my spending in</Text>
          <View style={styles.chipWrap}>
            {expenseCategories.map((c) => chip(c, c, c === category, () => setCategory(c)))}
          </View>
        </View>
        <View style={{ gap: 6 }}>
          <Text style={styles.fieldLabel}>From</Text>
          <View style={styles.chipWrap}>
            {chip('all', 'All accounts', !ledgerId, () => setLedgerId(undefined))}
            {activeLedgers.map((l) =>
              chip(l.id, l.name, l.id === ledgerId, () => setLedgerId(l.id)),
            )}
          </View>
        </View>
        {notesSwitch(notes, setNotes)}
        <Text style={styles.copy}>
          Members will see your name and this month’s and last month’s {category} expenses. Your
          accounts and balances are never shared.
          {replaces ? ` The shared cap replaces the one on your existing ${category} budget.` : ''}
        </Text>
        {primary('Join budget', () => handleJoin(incoming, from), !hasName)}
      </>
    );
  };

  const renderMember = (member: MemberSpending) => {
    const open = expanded === member.id;
    const Icon = open ? ChevronUp : ChevronDown;
    return (
      <View key={member.id} style={styles.panel}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setExpanded(open ? null : member.id)}
          style={styles.row}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.memberName}>
              {member.name}
              {member.isSelf ? ' (you)' : ''}
              {member.isOwner ? ' · owner' : ''}
            </Text>
            <Text style={styles.copy}>
              {member.updatedAt ? `As of ${formatUpdated(member.updatedAt)}` : 'Always up to date'}
            </Text>
          </View>
          <Text style={styles.memberAmount}>{formatReportingMoney(member.total)}</Text>
          <Icon size={16} color={colors.stone500} />
        </Pressable>
        {open ? (
          <View style={{ gap: 6 }}>
            {member.entries.length === 0 ? (
              <Text style={styles.copy}>No spending in this month.</Text>
            ) : (
              member.entries.map((entry, i) => (
                <View key={i} style={styles.row}>
                  <Text style={[styles.copy, { width: 24 }]}>{entry.day}</Text>
                  <Text style={[styles.copy, { flex: 1 }]} numberOfLines={1}>
                    {entry.note || 'Expense'}
                  </Text>
                  <Text style={styles.copy}>{formatReportingMoney(entry.amount)}</Text>
                </View>
              ))
            )}
            {isOwner && !member.isSelf ? (
              <Pressable accessibilityRole="button" onPress={() => confirmRemove(member)} hitSlop={8}>
                <Text style={styles.danger}>Remove {member.name}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  const renderDetails = () => {
    if (!shared || !budget) return null;
    const total = spending.reduce((sum, member) => sum + member.total, 0);
    return (
      <>
        <View style={{ gap: 4 }}>
          <Text style={styles.total}>{formatReportingMoney(total)}</Text>
          <Text style={styles.copy}>
            spent together{lastMonth ? ' last month' : ` of ${formatReportingMoney(progress?.cap ?? 0)}`}
          </Text>
          {progress && progress.missingCurrencyCodes.length > 0 ? (
            <Text style={styles.copy}>
              Estimate: missing rates for {progress.missingCurrencyCodes.join(', ')}
            </Text>
          ) : null}
        </View>
        <View style={styles.chipWrap}>
          {chip('this', 'This month', !lastMonth, () => setLastMonth(false))}
          {chip('last', 'Last month', lastMonth, () => setLastMonth(true))}
        </View>
        <View style={{ gap: 10 }}>{spending.map(renderMember)}</View>
        {primary(SEND_LABEL, sendMine)}
        <Text style={styles.copy}>
          Sends your latest spending. To get theirs, open the file they send you.
        </Text>
        {secondary('Open a file they sent', openFile)}
        <View style={styles.row}>
          <View style={{ flex: 1 }}>{secondary('Show my code', showMine)}</View>
          <View style={{ flex: 1 }}>
            {secondary('Scan their code', () => setStep({ name: 'scan' }))}
          </View>
        </View>
        {notesSwitch(shared.shareNotes, (next) => setShareNotes(shared.budgetId, next))}
        {isOwner && shared.removedMembers.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.fieldLabel}>Removed</Text>
            {shared.removedMembers.map((member) => (
              <View key={member.id} style={styles.row}>
                <Text style={[styles.copy, { flex: 1 }]}>{member.name}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => allowSharedMember(shared.budgetId, member.id)}
                  hitSlop={8}
                >
                  <Text style={styles.link}>Allow back</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        {secondary(isOwner ? 'Edit name or cap' : 'Edit my settings', () => onEditBudget(budget))}
        <Pressable accessibilityRole="button" onPress={confirmStop} style={styles.stop}>
          <Text style={styles.danger}>{isOwner ? 'Stop sharing' : 'Leave shared budget'}</Text>
        </Pressable>
      </>
    );
  };

  const renderStep = () => {
    switch (step.name) {
      case 'start':
        return renderStart();
      case 'details':
        return renderDetails();
      case 'join':
        return renderJoin(step.incoming, step.from);
      case 'receive':
        return (
          <>
            <Text style={styles.copy}>
              Got a budget file on WhatsApp? Tap it in the chat and open it with Homwe. If that
              is not offered, save the file and choose it here.
            </Text>
            {primary('Choose a file', openFile)}
            {secondary('Scan a QR code', () => setStep({ name: 'scan' }))}
          </>
        );
      case 'scan':
        return (
          <>
            <BudgetScanner onScanned={(incoming) => handleIncoming(incoming, 'code')} />
            {shared ? secondary('Show my code instead', showMine) : null}
          </>
        );
      case 'show':
        return (
          <>
            <Text style={styles.copy}>{step.hint}</Text>
            <QrFrames frames={step.frames} size={Math.min(width - 72, 320)} />
            <Text style={styles.copy}>
              Anyone who scans or photographs this code can read the shared figures.
            </Text>
            {primary('Now scan their code', () => setStep({ name: 'scan' }))}
            {secondary('Done', onClose)}
          </>
        );
      case 'result':
        return (
          <>
            <Text style={styles.panelTitle}>{step.title}</Text>
            <Text style={styles.copy}>{step.body}</Text>
            {step.canReply ? primary(SEND_LABEL, sendMine) : null}
            {step.canReply ? secondary('Show my code', showMine) : null}
            {secondary('Done', onClose)}
          </>
        );
    }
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
            <Text style={styles.sheetTitle} numberOfLines={1}>
              {step.name === 'details' && shared
                ? shared.name
                : TITLES[step.name]}
            </Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close">
              <X size={20} color={colors.stone500} />
            </Pressable>
          </View>
          <ScrollView
            key={step.name}
            contentContainerStyle={{ gap: 16, paddingBottom: 8 }}
            keyboardShouldPersistTaps="handled"
          >
            {visible ? renderStep() : null}
          </ScrollView>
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
    sheetHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    sheetTitle: { flex: 1, fontFamily: fonts.displayLight, fontSize: 22, color: colors.ink },
    fieldLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 10,
      letterSpacing: 1.5,
      textTransform: 'uppercase',
      color: colors.stone500,
    },
    copy: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.stone500 },
    input: {
      fontFamily: fonts.body,
      fontSize: 15,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.borderSoft,
      color: colors.ink,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.chip,
    },
    chipLabel: { fontFamily: fonts.bodyMedium, fontSize: 12 },
    panel: {
      gap: 8,
      padding: 14,
      borderRadius: 16,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    panelTitle: { fontFamily: fonts.displayLight, fontSize: 20, color: colors.ink },
    total: { fontFamily: fonts.displayLight, fontSize: 32, color: colors.ink },
    memberName: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
    memberAmount: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
    link: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.rust },
    danger: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.clay },
    stop: { alignItems: 'center', paddingVertical: 8 },
    submit: {
      backgroundColor: colors.ink,
      paddingVertical: 14,
      borderRadius: 999,
      alignItems: 'center',
    },
    submitLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 14,
      color: colors.paper,
      letterSpacing: 0.5,
    },
    secondary: {
      backgroundColor: colors.chip,
      paddingVertical: 13,
      borderRadius: 999,
      alignItems: 'center',
    },
    secondaryLabel: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.inkSoft },
  });
