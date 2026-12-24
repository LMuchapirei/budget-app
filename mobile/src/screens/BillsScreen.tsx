import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Bell, ChevronDown, ChevronUp, Paperclip } from 'lucide-react-native';
import { BillSheet, type BillAction } from '../components/BillSheet';
import { CategoryBadge } from '../components/CategoryBadge';
import { ConfirmOccurrenceSheet } from '../components/forms/ConfirmOccurrenceSheet';
import { DatePickerSheet } from '../components/forms/DatePickerSheet';
import { PaymentEvidenceSheet } from '../components/forms/PaymentEvidenceSheet';
import { Empty } from '../components/ui/Layout';
import type { BillNotice } from '../components/BillToast';
import { useBudget } from '../context/BudgetContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import type { ConfirmOccurrenceOverride, ScheduledOccurrence } from '../types';
import { groupBills } from '../utils/billGroups';
import { dueLabel } from '../utils/leftToSpend';
import { formatISODate, normalizeRecurringSchedule, parseISODate } from '../utils/recurring';

/** iOS drops a sheet opened while another is still closing. */
const SHEET_SWAP_MS = 400;
const FEW = 3;

const shortDay = (iso: string) =>
  parseISODate(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');

export function BillsScreen({ onNotice }: { onNotice: (notice: BillNotice) => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    addPaymentEvidence,
    clearOccurrenceStatus,
    confirmOccurrence,
    convertAmountToReporting,
    customCategories,
    evidenceForOccurrence,
    formatMoneyForLedger,
    formatReportingMoney,
    postponeOccurrence,
    removePaymentEvidence,
    requestScheduledNotificationPermission,
    scheduledNotificationStatus,
    scheduledOccurrences,
    skipOccurrence,
    syncScheduledNotifications,
    undoConfirmOccurrence,
  } = useBudget();

  const [selected, setSelected] = useState<ScheduledOccurrence | null>(null);
  const [confirming, setConfirming] = useState<ScheduledOccurrence | null>(null);
  const [postponing, setPostponing] = useState<ScheduledOccurrence | null>(null);
  const [proofing, setProofing] = useState<ScheduledOccurrence | null>(null);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState('');

  const today = formatISODate(new Date());
  const bills = useMemo(() => groupBills(scheduledOccurrences, today), [scheduledOccurrences, today]);
  const total = (list: ScheduledOccurrence[]) =>
    list.reduce((sum, o) => sum + convertAmountToReporting(o.amount, o.currencyCode).amount, 0);
  const paid = total(bills.month.paid);
  const toPay = total(bills.month.toPay);
  const all = paid + toPay;

  const money = (o: ScheduledOccurrence) => formatMoneyForLedger(o.amount, o.source.ledgerId);
  const settle = (o: ScheduledOccurrence, override?: ConfirmOccurrenceOverride) => {
    // Marked today means paid today, unless the longer form says otherwise.
    confirmOccurrence(o.id, override ?? { date: today });
    onNotice({
      occurrenceId: o.id,
      action: 'settled',
      title: `${o.source.description} ${o.type === 'income' ? 'received' : 'paid'}`,
      meta: formatMoneyForLedger(override?.amount ?? o.amount, override?.ledgerId ?? o.source.ledgerId),
    });
  };

  const act = (action: BillAction) => {
    const o = selected;
    if (!o) return;
    setSelected(null);
    const later = (open: () => void) => setTimeout(open, SHEET_SWAP_MS);
    if (action === 'settle') settle(o);
    if (action === 'settleWithDetails') later(() => setConfirming(o));
    if (action === 'postpone') later(() => setPostponing(o));
    if (action === 'proof') later(() => setProofing(o));
    if (action === 'reopen') {
      if (o.recordStatus === 'confirmed') undoConfirmOccurrence(o.id);
      else clearOccurrenceStatus(o.id);
    }
    if (action === 'skip') {
      skipOccurrence(o.id);
      onNotice({ occurrenceId: o.id, action: 'skipped', title: `${o.source.description} skipped`, meta: 'Nothing was recorded' });
    }
  };

  const remindersOn = scheduledNotificationStatus === 'granted';
  const handleReminders = async () => {
    setSyncing(true);
    setSyncNote('');
    try {
      if (remindersOn) {
        const { scheduled } = await syncScheduledNotifications();
        setSyncNote(`${scheduled} reminder${scheduled === 1 ? '' : 's'} set.`);
      } else {
        const status = await requestScheduledNotificationPermission();
        setSyncNote(status === 'granted' ? 'Reminders are on.' : 'Allow notifications in your phone settings.');
      }
    } finally {
      setSyncing(false);
    }
  };

  const row = (o: ScheduledOccurrence, index: number) => {
    const done = o.status === 'confirmed' || o.status === 'skipped' || bills.paid.includes(o);
    const late = !done && o.daysUntilDue < 0;
    const automatic = normalizeRecurringSchedule(o.source)?.postMode === 'auto';
    const proofs = evidenceForOccurrence(o.id).length;
    const when = done
      ? shortDay(o.dueDate)
      : late
      ? `${dueLabel(o.daysUntilDue)} · ${shortDay(o.dueDate).slice(4)}`
      : o.daysUntilDue <= 7
      ? `${dueLabel(o.daysUntilDue)} · ${shortDay(o.dueDate).slice(4)}`
      : shortDay(o.dueDate);
    const note = o.status === 'skipped' ? 'Skipped' : o.status === 'postponed' ? 'Postponed' : automatic && !done ? 'Adds itself' : '';
    return (
      <View key={o.id} style={[styles.row, index > 0 && styles.divider]}>
        {done || automatic ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Mark ${o.source.description} as ${o.type === 'income' ? 'received' : 'paid'}`}
            onPress={() => settle(o)}
            style={({ pressed }) => [styles.tick, pressed && { opacity: 0.6 }]}
          >
            <View style={[styles.circle, late && { borderColor: colors.clay }]} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${o.source.description}, ${money(o)}, ${when}. More options`}
          onPress={() => setSelected(o)}
          style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.7 }]}
        >
          <CategoryBadge category={o.source.category} customCategories={customCategories} name={o.source.description} />
          <View style={styles.copy}>
            <Text style={styles.name} numberOfLines={1}>
              {o.source.description}
            </Text>
            <Text style={[styles.meta, late && { color: colors.clay }]} numberOfLines={2}>
              {when}
              {note ? ` · ${note}` : ''}
            </Text>
            {o.ledgerArchived ? <Text style={styles.warning}>Its account is archived</Text> : null}
          </View>
          {proofs > 0 ? <Paperclip size={14} color={colors.moss} /> : null}
          <Text style={[styles.amount, o.type === 'income' && { color: colors.moss }]}>
            {o.type === 'income' ? '+' : ''}
            {money(o)}
          </Text>
        </Pressable>
      </View>
    );
  };

  const group = (id: string, title: string, list: ScheduledOccurrence[], options: { closed?: boolean; alert?: boolean; noTotal?: boolean } = {}) => {
    if (list.length === 0) return null;
    const open = opened[id] ?? false;
    const shown = options.closed ? (open ? list : []) : open ? list : list.slice(0, FEW);
    const canToggle = options.closed || list.length > FEW;
    const Chevron = open ? ChevronUp : ChevronDown;
    return (
      <View key={id}>
        <Pressable
          accessibilityRole={canToggle ? 'button' : 'header'}
          accessibilityState={canToggle ? { expanded: open } : undefined}
          disabled={!canToggle}
          onPress={() => setOpened({ ...opened, [id]: !open })}
          style={styles.groupHead}
        >
          <Text style={[styles.groupTitle, options.alert && { color: colors.clay }]}>{title}</Text>
          <Text style={styles.groupTotal}>
            {canToggle ? (open && !options.closed ? 'Show less' : `${options.closed ? '' : 'All '}${list.length}`) : options.noTotal ? '' : formatReportingMoney(total(list))}
          </Text>
          {canToggle ? <Chevron size={16} color={colors.stone500} /> : null}
        </Pressable>
        {shown.length > 0 ? <View style={styles.card}>{shown.map(row)}</View> : null}
      </View>
    );
  };

  return (
    <View style={{ gap: 14 }}>
      {all > 0 ? (
        <View style={styles.summary}>
          <Text style={styles.summaryTitle}>
            {parseISODate(today).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
          </Text>
          <View style={styles.figures}>
            {[
              { label: 'Bills', value: all, color: colors.ink },
              { label: 'Paid', value: paid, color: colors.moss },
              { label: 'To pay', value: toPay, color: colors.ink },
            ].map(({ label, value, color }) => (
              <View key={label} style={{ flexShrink: 1 }}>
                <Text style={styles.figureLabel}>{label}</Text>
                <Text style={[styles.figure, { color }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatReportingMoney(value)}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(paid / all) * 100}%` }]} />
          </View>
        </View>
      ) : null}

      {scheduledOccurrences.length === 0 ? (
        <Empty msg="No bills yet. Add one and turn on Recurring." />
      ) : null}

      {group('late', 'Late', bills.late, { alert: true })}
      {group('week', 'Next 7 days', bills.week)}
      {group('later', 'Later', bills.later)}
      {/* Covers three months, so a total would look like one payday. */}
      {group('income', 'Coming in', bills.income, { noTotal: true })}
      {group('paid', 'Paid and received', bills.paid, { closed: true })}
      {group('skipped', 'Skipped', bills.skipped, { closed: true })}

      <View style={styles.reminders}>
        <Bell size={20} color={colors.rust} />
        <View style={styles.copy}>
          <Text style={styles.name}>Reminders are {remindersOn ? 'on' : 'off'}</Text>
          <Text style={styles.meta}>{syncNote || 'A nudge on this phone before each one is due'}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={syncing || scheduledOccurrences.length === 0}
          onPress={handleReminders}
          style={[styles.reminderButton, scheduledOccurrences.length === 0 && { opacity: 0.45 }]}
        >
          {syncing ? (
            <ActivityIndicator size="small" color={colors.paper} />
          ) : (
            <Text style={styles.reminderLabel}>{remindersOn ? 'Refresh' : 'Turn on'}</Text>
          )}
        </Pressable>
      </View>

      <BillSheet
        occurrence={selected}
        settled={selected ? bills.paid.includes(selected) : false}
        proofCount={selected ? evidenceForOccurrence(selected.id).length : 0}
        onAction={act}
        onClose={() => setSelected(null)}
      />
      <ConfirmOccurrenceSheet
        visible={Boolean(confirming)}
        occurrence={confirming}
        onConfirm={(override) => {
          if (confirming) settle(confirming, override);
          setConfirming(null);
        }}
        onClose={() => setConfirming(null)}
      />
      <DatePickerSheet
        visible={Boolean(postponing)}
        title="Postpone to"
        value={postponing && postponing.effectiveDueDate > today ? postponing.effectiveDueDate : today}
        min={today}
        onSelect={(iso) => {
          if (postponing) {
            postponeOccurrence(postponing.id, iso);
            onNotice({
              occurrenceId: postponing.id,
              action: 'postponed',
              title: `${postponing.source.description} postponed`,
              meta: `Now due ${shortDay(iso)}`,
            });
          }
          setPostponing(null);
        }}
        onClose={() => setPostponing(null)}
      />
      <PaymentEvidenceSheet
        visible={Boolean(proofing)}
        occurrence={proofing}
        evidence={proofing ? evidenceForOccurrence(proofing.id) : []}
        onAdd={(draft) => {
          if (proofing) addPaymentEvidence(proofing.id, draft);
        }}
        onRemove={removePaymentEvidence}
        onClose={() => setProofing(null)}
      />
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    summary: { padding: 18, borderRadius: 24, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.cream },
    summaryTitle: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
    figures: { flexDirection: 'row', justifyContent: 'space-between', gap: 14, marginTop: 14 },
    figureLabel: { fontFamily: fonts.body, fontSize: 13, color: colors.stone500 },
    figure: { fontFamily: fonts.display, fontSize: 23, marginTop: 2 },
    track: { height: 8, borderRadius: 4, backgroundColor: colors.chip, marginTop: 14, overflow: 'hidden' },
    fill: { height: 8, borderRadius: 4, backgroundColor: colors.moss },
    groupHead: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
    groupTitle: { flex: 1, fontFamily: fonts.bodySemibold, fontSize: 16, color: colors.ink },
    groupTotal: { fontFamily: fonts.body, fontSize: 14, color: colors.stone500 },
    card: { paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.cream },
    row: { flexDirection: 'row', alignItems: 'center' },
    divider: { borderTopWidth: 1, borderTopColor: colors.borderSoft },
    tick: { width: 44, minHeight: 52, marginLeft: -8, alignItems: 'center', justifyContent: 'center' },
    circle: {
      width: 28,
      height: 28,
      borderRadius: 14,
      borderWidth: 2,
      borderColor: colors.stone400,
    },
    rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 10 },
    copy: { flex: 1, minWidth: 0 },
    name: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
    meta: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.stone500, marginTop: 1 },
    warning: { fontFamily: fonts.body, fontSize: 12, color: colors.clay },
    amount: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
    reminders: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      marginTop: 10,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      backgroundColor: colors.cream,
    },
    reminderButton: {
      minWidth: 84,
      height: 44,
      borderRadius: 22,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.rust,
    },
    reminderLabel: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.paper },
  });
