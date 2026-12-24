import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { CheckCircle2, Flag, Pencil, Plus, QrCode, Target, X } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { ALL_LEDGER_ID, useBudget } from '../context/BudgetContext';
import { useLock } from '../context/LockContext';
import { AccountStrip } from '../components/AccountStrip';
import { CategoryBadge } from '../components/CategoryBadge';
import { ClassicAccountPanel } from '../components/classic/ClassicAccountPanel';
import { MonthOverview } from '../components/MonthOverview';
import { MonthPicker } from '../components/MonthPicker';
import { NextBills } from '../components/NextBills';
import { SpendHero } from '../components/SpendHero';
import { useAccountTotals } from '../components/useAccountTotals';
import { Section, Empty } from '../components/ui/Layout';
import { TxRow } from '../components/ui/TxRow';
import { LedgerSheet } from '../components/forms/LedgerSheet';
import { BudgetSheet } from '../components/forms/BudgetSheet';
import { SharedBudgetSheet } from '../components/forms/SharedBudgetSheet';
import { GoalSheet } from '../components/forms/GoalSheet';
import type {
  Budget,
  BudgetProgress,
  CustomCategory,
  Goal,
  GoalProgress,
  LedgerAccount,
  SharedBudgetCore,
  Transaction,
  TxType,
  FxRateStatus,
} from '../types';
import { colorFor, fonts } from '../theme';
import { dayLabel } from '../utils/leftToSpend';
import { formatISODate } from '../utils/recurring';
import { createLookStyles } from '../lookStyles';
import { SheetModal } from '../components/ui/SheetModal';

// Home shows the few that matter. The rest are one tap away.
const FEW_ENTRIES = 5;
const MORE_ENTRIES = 20;
const FEW_CARDS = 2;

type EntryTab = 'all' | TxType | 'transfer';

interface DashboardScreenProps {
  onOpenBills: () => void;
  onAddIncome: () => void;
  onEditTransaction: (t: Transaction) => void;
  /** A shared budget update opened from another app. */
  openedUpdate: SharedBudgetCore | null;
  onUpdateHandled: () => void;
}

// iOS drops a modal that is presented while another is still sliding away.
const MODAL_SWAP_MS = 400;

function parseIsoDate(iso: string) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatRateDate(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getAllAccountsMeta(
  currencyCode: string,
  fxStatus: FxRateStatus,
  rateAsOf?: string,
  missingCurrencyCodes: string[] = [],
  fxError?: string | null,
) {
  if (fxStatus === 'loading') return `Updating ${currencyCode} rates - partial estimate`;
  if (missingCurrencyCodes.length > 0) {
    return `Partial estimate in ${currencyCode} - missing ${missingCurrencyCodes.join(', ')}`;
  }
  if (fxStatus === 'error') {
    return `Estimated in ${currencyCode} - rates unavailable${fxError ? ` (${fxError})` : ''}`;
  }
  const date = formatRateDate(rateAsOf);
  return `Estimated in ${currencyCode}${date ? ` - rates ${date}` : ''}`;
}

export function DashboardScreen({
  onOpenBills,
  onAddIncome,
  onEditTransaction,
  openedUpdate,
  onUpdateHandled,
}: DashboardScreenProps) {
  const { isLocked } = useLock();
  const { colors, look } = useTheme();
  const classic = look === 'classic';
  const {
    scopedTransactions,
    ledgers,
    activeLedgers,
    activeLedgerId,
    activeLedger,
    customCategories,
    budgetProgress,
    sharedForBudget,
    goalProgress,
    markGoalComplete,
    dateFilter,
    reportingCurrency,
    fxRates,
    fxStatus,
    fxError,
    formatActiveMoney,
    formatReportingMoney,
    convertAmountToReporting,
    ledgerBalance,
    maskAccountNumber,
  } = useBudget();

  const styles = useMemo(() => createStyles(colors), [colors]);
  const [entryTab, setEntryTab] = useState<EntryTab>('all');
  const [showAllEntries, setShowAllEntries] = useState(false);
  const [entryLimit, setEntryLimit] = useState(MORE_ENTRIES);
  const [showAllBudgets, setShowAllBudgets] = useState(false);
  const [showAllGoals, setShowAllGoals] = useState(false);
  const [ledgerSheet, setLedgerSheet] = useState<
    { mode: 'add' } | { mode: 'edit'; ledger: LedgerAccount } | null
  >(null);
  const [showArchivedSheet, setShowArchivedSheet] = useState(false);
  const [budgetSheet, setBudgetSheet] = useState<
    { mode: 'add' } | { mode: 'edit'; budget: Budget } | null
  >(null);
  const [sharedSheet, setSharedSheet] = useState<{
    budgetId: string | null;
    incoming?: SharedBudgetCore;
  } | null>(null);
  const [goalSheet, setGoalSheet] = useState<
    { mode: 'add' } | { mode: 'edit'; goal: Goal } | null
  >(null);
  const [showCompletedGoals, setShowCompletedGoals] = useState(false);

  const otherSheetOpen =
    ledgerSheet !== null ||
    budgetSheet !== null ||
    goalSheet !== null ||
    showArchivedSheet ||
    showCompletedGoals;

  useEffect(() => {
    if (!openedUpdate || otherSheetOpen) return;
    if (isLocked) {
      // Sheets cover the lock screen, so get ours out of the way to unlock.
      setSharedSheet(null);
      return;
    }
    const timer = setTimeout(() => {
      setSharedSheet({ budgetId: null, incoming: openedUpdate });
      onUpdateHandled();
    }, MODAL_SWAP_MS);
    return () => clearTimeout(timer);
    // `onUpdateHandled` is a new function every render and must not restart the timer.
  }, [openedUpdate, otherSheetOpen, isLocked]);

  const visibleBudgets = useMemo(() => {
    if (activeLedgerId === ALL_LEDGER_ID) return budgetProgress;
    return budgetProgress.filter(
      (item) =>
        !item.budget.ledgerId || item.budget.ledgerId === activeLedgerId,
    );
  }, [budgetProgress, activeLedgerId]);

  const archivedLedgers = useMemo(
    () => ledgers.filter((l) => l.archived),
    [ledgers],
  );

  const activeGoalProgress = useMemo(
    () => goalProgress.filter((item) => item.goal.status !== 'completed'),
    [goalProgress],
  );

  const completedGoalProgress = useMemo(
    () => goalProgress.filter((item) => item.goal.status === 'completed'),
    [goalProgress],
  );

  // Transactions filtered to the active date range
  const monthlyTxs = useMemo(() => {
    const start = parseIsoDate(dateFilter.startDate);
    const end = parseIsoDate(dateFilter.endDate);
    end.setHours(23, 59, 59, 999);
    return scopedTransactions.filter((t) => {
      const d = parseIsoDate(t.date);
      return d >= start && d <= end;
    });
  }, [scopedTransactions, dateFilter]);

  const today = formatISODate(new Date());
  const onePerTransfer = (items: Transaction[]) =>
    activeLedgerId === ALL_LEDGER_ID
      ? items.filter((t) => !t.transferPairId || t.transferDirection === 'out')
      : items;
  // Sorting keeps the order things were added in within a day, newest first.
  const newestFirst = (items: Transaction[]) => [...items].sort((a, b) => b.date.localeCompare(a.date));

  // Closed, the list is simply the latest. Open, it follows the dates and type chosen above it.
  const matching = useMemo(() => {
    if (!classic && !showAllEntries) {
      return newestFirst(onePerTransfer(scopedTransactions.filter((t) => t.date <= today)));
    }
    return newestFirst(onePerTransfer(monthlyTxs)).filter((t) =>
      entryTab === 'all'
        ? true
        : entryTab === 'transfer'
        ? Boolean(t.transferPairId)
        : !t.transferPairId && t.type === entryTab,
    );
  }, [activeLedgerId, classic, entryTab, monthlyTxs, scopedTransactions, showAllEntries, today]);
  const entries = matching.slice(0, classic || showAllEntries ? entryLimit : FEW_ENTRIES);
  const days = entries.reduce<{ date: string; items: Transaction[] }[]>((list, t) => {
    const last = list[list.length - 1];
    if (last?.date === t.date) last.items.push(t);
    else list.push({ date: t.date, items: [t] });
    return list;
  }, []);

  const totals = useAccountTotals();
  // The same balances as the accounts listed, so the total always adds up.
  const allBalance = activeLedgers.reduce(
    (sum, ledger) => sum + convertAmountToReporting(ledgerBalance(ledger.id), ledger.currencyCode).amount,
    0,
  );
  // The ones closest to their limit matter most.
  const sortedBudgets = classic ? visibleBudgets : [...visibleBudgets].sort((a, b) => b.percent - a.percent);
  const shownBudgets = classic || showAllBudgets ? sortedBudgets : sortedBudgets.slice(0, FEW_CARDS);
  const shownGoals = classic || showAllGoals ? activeGoalProgress : activeGoalProgress.slice(0, FEW_CARDS);
  const maskedAccountNumber = activeLedger ? maskAccountNumber(activeLedger.accountNumber) : '';
  const allAccountsMeta = activeLedger
    ? ''
    : getAllAccountsMeta(
        reportingCurrency.code,
        fxStatus,
        fxRates?.asOf,
        totals.missingCurrencyCodes,
        fxError,
      );

  const entryTabs: { id: EntryTab; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'expense', label: 'Expenses' },
    { id: 'income', label: 'Income' },
    { id: 'transfer', label: 'Transfers' },
  ];

  const moreButton = (classic || showAllEntries) && matching.length > entryLimit ? (
    <Pressable
      accessibilityRole="button"
      onPress={() => setEntryLimit(entryLimit + MORE_ENTRIES)}
      style={styles.moreButton}
    >
      <Text style={styles.budgetAddLabel}>Show more ({matching.length - entryLimit} left)</Text>
    </Pressable>
  ) : null;

  const typeFilter = (
    <View style={styles.entryTabs}>
      {entryTabs.map(({ id, label }) => {
        const active = entryTab === id;
        const activeBg =
          id === 'expense'
            ? colors.clay
            : id === 'income'
            ? colors.moss
            : id === 'transfer'
            ? colors.rust
            : colors.ink;
        return (
          <Pressable
            key={id}
            onPress={() => setEntryTab(id)}
            style={[
              styles.entryTab,
              active && { backgroundColor: activeBg },
            ]}
          >
            <Text
              style={[
                styles.entryTabLabel,
                { color: active ? colors.paper : colors.inkSoft },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const accountActions = {
    allBalance,
    note: allAccountsMeta,
    onEdit: (ledger: LedgerAccount) => setLedgerSheet({ mode: 'edit', ledger }),
    onAdd: () => setLedgerSheet({ mode: 'add' }),
    archivedCount: archivedLedgers.length,
    onOpenArchived: () => setShowArchivedSheet(true),
  };

  const budgetsSection = (
    <Section
      title="Budgets"
      subtitle={classic && visibleBudgets.length > 0 ? `${visibleBudgets.length} active` : undefined}
      action={
        !classic && visibleBudgets.length > FEW_CARDS
          ? {
              label: showAllBudgets ? 'Show less' : `See all ${visibleBudgets.length}`,
              onPress: () => setShowAllBudgets(!showAllBudgets),
            }
          : undefined
      }
    >
      {visibleBudgets.length === 0 ? (
        <Pressable
          onPress={() => setBudgetSheet({ mode: 'add' })}
          style={styles.budgetEmpty}
        >
          <Target size={20} color={colors.rust} />
          <Text style={styles.budgetEmptyTitle}>Set your first budget</Text>
          <Text style={styles.budgetEmptyCopy}>
            Cap monthly spending per category and watch your progress.
          </Text>
        </Pressable>
      ) : (
        <View style={{ gap: 10 }}>
          {shownBudgets.map((progress) => (
            <BudgetProgressCard
              key={progress.budget.id}
              progress={progress}
              ledgers={ledgers}
              memberCount={sharedForBudget(progress.budget.id)?.members.length}
              onPress={() =>
                sharedForBudget(progress.budget.id)
                  ? setSharedSheet({ budgetId: progress.budget.id })
                  : setBudgetSheet({ mode: 'edit', budget: progress.budget })
              }
              formatMoney={formatReportingMoney}
              customCategories={customCategories}
            />
          ))}
          <Pressable
            onPress={() => setBudgetSheet({ mode: 'add' })}
            style={styles.budgetAddRow}
          >
            <Plus size={14} color={colors.rust} />
            <Text style={styles.budgetAddLabel}>Add a budget</Text>
          </Pressable>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => setSharedSheet({ budgetId: null })}
        style={[styles.budgetAddRow, { marginTop: 10 }]}
      >
        <QrCode size={14} color={colors.rust} />
        <Text style={styles.budgetAddLabel}>Join a shared budget</Text>
      </Pressable>
    </Section>
  );

  const goalsSection = (
    <Section
      title="Goals"
      subtitle={classic && activeGoalProgress.length > 0 ? `${activeGoalProgress.length} tracking` : undefined}
      action={
        !classic && activeGoalProgress.length > FEW_CARDS
          ? {
              label: showAllGoals ? 'Show less' : `See all ${activeGoalProgress.length}`,
              onPress: () => setShowAllGoals(!showAllGoals),
            }
          : undefined
      }
    >
      {activeGoalProgress.length === 0 ? (
        <Pressable
          onPress={() => setGoalSheet({ mode: 'add' })}
          style={styles.goalEmpty}
        >
          <Flag size={20} color={colors.rust} />
          <Text style={styles.budgetEmptyTitle}>Create a savings goal</Text>
          <Text style={styles.budgetEmptyCopy}>
            Link a savings account and track progress automatically.
          </Text>
        </Pressable>
      ) : (
        <View style={{ gap: 10 }}>
          {shownGoals.map((progress) => (
            <GoalProgressCard
              key={progress.goal.id}
              progress={progress}
              onPress={() => setGoalSheet({ mode: 'edit', goal: progress.goal })}
              onMarkComplete={() => markGoalComplete(progress.goal.id)}
            />
          ))}
          <Pressable
            onPress={() => setGoalSheet({ mode: 'add' })}
            style={styles.budgetAddRow}
          >
            <Plus size={14} color={colors.rust} />
            <Text style={styles.budgetAddLabel}>Add a goal</Text>
          </Pressable>
        </View>
      )}
      {completedGoalProgress.length > 0 ? (
        <Pressable
          onPress={() => setShowCompletedGoals(true)}
          style={styles.completedGoalsFooter}
        >
          <CheckCircle2 size={14} color={colors.stone500} />
          <Text style={styles.completedGoalsFooterLabel}>
            {completedGoalProgress.length} completed
          </Text>
        </Pressable>
      ) : null}
    </Section>
  );

  return (
    <View style={{ gap: classic ? 32 : 20 }}>
      {classic ? (
        <>
          <ClassicAccountPanel {...accountActions} />
          <MonthOverview />
          {budgetsSection}
          {goalsSection}
          <Section title="Recent Entries" subtitle={`${entries.length} shown`}>
            <View style={{ marginBottom: 12 }}>{typeFilter}</View>
            {entries.length === 0 ? (
              <Empty msg="No entries for this period." />
            ) : (
              <View style={styles.list}>
                {entries.map((t, i) => (
                  <TxRow
                    key={t.id}
                    t={t}
                    isLast={i === entries.length - 1}
                    customCategories={customCategories}
                    onEdit={onEditTransaction}
                  />
                ))}
              </View>
            )}
            {moreButton}
          </Section>
        </>
      ) : (
        <>
          {activeLedger ? (
            <View style={styles.accountHero}>
              <Text style={styles.accountHeroLabel}>
                {[activeLedger.name, activeLedger.currencyCode, maskedAccountNumber].filter(Boolean).join(' · ')}
              </Text>
              <Text
                style={[styles.accountHeroBalance, totals.balance < 0 && { color: colors.clay }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {totals.balance < 0 ? '-' : ''}
                {formatActiveMoney(Math.abs(totals.balance))}
              </Text>
              <Text style={styles.accountHeroMeta}>
                {formatActiveMoney(totals.income)} in, {formatActiveMoney(totals.expenses)} out so far
              </Text>
            </View>
          ) : (
            <SpendHero onAddIncome={onAddIncome} />
          )}
          <AccountStrip {...accountActions} />
          <NextBills onOpenBills={onOpenBills} />
          <Section
            title={showAllEntries ? 'All entries' : 'Latest'}
            action={
              showAllEntries || matching.length > FEW_ENTRIES
                ? {
                    label: showAllEntries ? 'Show less' : 'See all',
                    onPress: () => {
                      setShowAllEntries(!showAllEntries);
                      setEntryLimit(MORE_ENTRIES);
                    },
                  }
                : undefined
            }
          >
            {showAllEntries ? (
              <View style={{ gap: 12 }}>
                <MonthPicker />
                {typeFilter}
              </View>
            ) : null}

            {entries.length === 0 ? (
              <Empty msg={showAllEntries ? 'No entries for this period.' : 'Nothing yet. Tap + to add your first.'} />
            ) : (
              days.map(({ date, items }) => (
                <View key={date}>
                  <Text style={styles.dayLabel}>{dayLabel(date, today)}</Text>
                  <View style={styles.list}>
                    {items.map((t, i) => (
                      <TxRow
                        key={t.id}
                        t={t}
                        isLast={i === items.length - 1}
                        customCategories={customCategories}
                        onEdit={onEditTransaction}
                        showDate={false}
                      />
                    ))}
                  </View>
                </View>
              ))
            )}
            {moreButton}
          </Section>
          {budgetsSection}
          {goalsSection}
        </>
      )}

      <LedgerSheet
        visible={ledgerSheet !== null}
        mode={ledgerSheet?.mode ?? 'add'}
        ledger={ledgerSheet?.mode === 'edit' ? ledgerSheet.ledger : null}
        onClose={() => setLedgerSheet(null)}
      />

      <BudgetSheet
        visible={budgetSheet !== null}
        mode={budgetSheet?.mode ?? 'add'}
        budget={budgetSheet?.mode === 'edit' ? budgetSheet.budget : null}
        onClose={() => setBudgetSheet(null)}
        onShare={(budget) =>
          setTimeout(() => setSharedSheet({ budgetId: budget.id }), MODAL_SWAP_MS)
        }
      />

      <SharedBudgetSheet
        visible={sharedSheet !== null}
        budgetId={sharedSheet?.budgetId ?? null}
        incoming={sharedSheet?.incoming}
        onClose={() => setSharedSheet(null)}
        onEditBudget={(budget) => {
          setSharedSheet(null);
          setTimeout(() => setBudgetSheet({ mode: 'edit', budget }), MODAL_SWAP_MS);
        }}
      />

      <GoalSheet
        visible={goalSheet !== null}
        mode={goalSheet?.mode ?? 'add'}
        goal={goalSheet?.mode === 'edit' ? goalSheet.goal : null}
        onClose={() => setGoalSheet(null)}
      />

      <ArchivedLedgersSheet
        visible={showArchivedSheet}
        ledgers={archivedLedgers}
        onClose={() => setShowArchivedSheet(false)}
        onPick={(ledger) => {
          setShowArchivedSheet(false);
          setLedgerSheet({ mode: 'edit', ledger });
        }}
      />

      <CompletedGoalsSheet
        visible={showCompletedGoals}
        goals={completedGoalProgress}
        onClose={() => setShowCompletedGoals(false)}
        onPick={(goal) => {
          setShowCompletedGoals(false);
          setGoalSheet({ mode: 'edit', goal });
        }}
      />
    </View>
  );
}

function ArchivedLedgersSheet({
  visible,
  ledgers,
  onClose,
  onPick,
}: {
  visible: boolean;
  ledgers: LedgerAccount[];
  onClose: () => void;
  onPick: (ledger: LedgerAccount) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SheetModal visible={visible} onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <Pressable style={styles.modalBackdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>Archived accounts</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={20} color={colors.stone500} />
            </Pressable>
          </View>
          {ledgers.length === 0 ? (
            <Text style={styles.archivedEmpty}>No archived accounts.</Text>
          ) : (
            <View style={{ gap: 10 }}>
              {ledgers.map((ledger) => (
                <Pressable
                  key={ledger.id}
                  onPress={() => onPick(ledger)}
                  style={styles.archivedRow}
                >
                  <View
                    style={[
                      styles.ledgerChipDot,
                      { backgroundColor: ledger.color || colors.rust },
                    ]}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.archivedRowName}>{ledger.name}</Text>
                    <Text style={styles.archivedRowMeta}>
                      {ledger.currencyCode}
                      {ledger.description ? ` - ${ledger.description}` : ''}
                    </Text>
                  </View>
                  <Pencil size={14} color={colors.stone500} />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </View>
    </SheetModal>
  );
}

function BudgetProgressCard({
  progress,
  ledgers,
  memberCount,
  onPress,
  formatMoney,
  customCategories,
}: {
  progress: BudgetProgress;
  ledgers: LedgerAccount[];
  /** Set when the budget is shared. */
  memberCount?: number;
  onPress: () => void;
  formatMoney: (n: number) => string;
  customCategories: CustomCategory[];
}) {
  const { colors, look } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { budget, spent, cap, percent, status, missingCurrencyCodes, carryOverAmount } = progress;
  const ledger = budget.ledgerId
    ? ledgers.find((l) => l.id === budget.ledgerId)
    : null;
  const accent =
    status === 'over' ? colors.clay : status === 'warning' ? colors.rust : colors.moss;
  const fillWidth = `${Math.min(100, Math.max(percent * 100, 0))}%` as any;
  const remaining = cap - spent;

  return (
    <Pressable onPress={onPress} style={styles.budgetCard}>
      <View style={styles.budgetCardHead}>
        <View style={styles.budgetCardTitleGroup}>
          {look === 'classic' ? (
            <View
              style={[styles.budgetCategoryDot, { backgroundColor: colorFor(budget.category, customCategories) }]}
            />
          ) : (
            <CategoryBadge category={budget.category} customCategories={customCategories} size={32} />
          )}
          <Text style={styles.budgetCardTitle}>{budget.category}</Text>
          {ledger ? (
            <View style={[styles.budgetLedgerPill, { borderColor: ledger.color || colors.borderSoft }]}>
              <Text style={styles.budgetLedgerPillLabel}>{ledger.name}</Text>
            </View>
          ) : null}
          {memberCount ? (
            <View style={[styles.budgetLedgerPill, { borderColor: colors.rust }]}>
              <Text style={styles.budgetLedgerPillLabel}>Shared · {memberCount}</Text>
            </View>
          ) : null}
        </View>
        <Text
          style={[
            styles.budgetStatusLabel,
            { color: accent },
          ]}
        >
          {status === 'over'
            ? 'Over'
            : status === 'warning'
            ? `${Math.round(percent * 100)}%`
            : `${Math.round(percent * 100)}%`}
        </Text>
      </View>

      <View style={styles.budgetBarTrack}>
        <View
          style={[
            styles.budgetBarFill,
            { width: fillWidth, backgroundColor: accent },
          ]}
        />
      </View>

      <View style={styles.budgetMetaRow}>
        <Text style={styles.budgetMetaPrimary}>
          {formatMoney(spent)} of {formatMoney(cap)}
        </Text>
        <Text
          style={[
            styles.budgetMetaSecondary,
            { color: remaining < 0 ? colors.clay : colors.stone500 },
          ]}
        >
          {remaining < 0
            ? `Over by ${formatMoney(Math.abs(remaining))}`
            : `${formatMoney(Math.max(remaining, 0))} left`}
        </Text>
      </View>

      {budget.carryOver && Math.abs(carryOverAmount) > 0.005 ? (
        <Text
          style={[
            styles.budgetWarning,
            { color: carryOverAmount < 0 ? colors.clay : colors.stone500 },
          ]}
        >
          Carry-over {carryOverAmount >= 0 ? '+' : '-'}
          {formatMoney(Math.abs(carryOverAmount))}
        </Text>
      ) : null}

      {missingCurrencyCodes.length > 0 ? (
        <Text style={styles.budgetWarning}>
          Estimate: missing rates for {missingCurrencyCodes.join(', ')}
        </Text>
      ) : null}
    </Pressable>
  );
}

function formatGoalMoney(value: number, symbol: string) {
  return `${symbol}${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function goalPacingLabel(progress: GoalProgress) {
  if (progress.pacing === 'complete') return 'Ready';
  if (progress.pacing === 'paused') return 'Paused';
  if (progress.pacing === 'behind') return 'Behind';
  if (progress.pacing === 'ahead') return 'Ahead';
  if (progress.pacing === 'on-track') return 'On track';
  return 'No deadline';
}

function deadlineLabel(progress: GoalProgress) {
  if (progress.pacing === 'complete') return 'Target reached';
  if (progress.goal.status === 'paused') return 'Paused';
  if (progress.daysRemaining == null) return 'No deadline';
  if (progress.daysRemaining < 0) return 'Deadline passed';
  if (progress.daysRemaining === 0) return 'Due today';
  return `${progress.daysRemaining} days left`;
}

function GoalProgressCard({
  progress,
  onPress,
  onMarkComplete,
}: {
  progress: GoalProgress;
  onPress: () => void;
  onMarkComplete: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { goal, saved, remaining, percent, pacing, suggestedMonthly } = progress;
  const completeReady = pacing === 'complete' && goal.status === 'active';
  const fillWidth = `${Math.min(100, Math.max(percent * 100, 0))}%` as any;
  const accent =
    pacing === 'behind'
      ? colors.clay
      : pacing === 'paused'
      ? colors.stone500
      : pacing === 'complete'
      ? colors.rust
      : colors.moss;

  return (
    <Pressable onPress={onPress} style={styles.goalCard}>
      <View style={styles.goalHead}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.goalTitle} numberOfLines={2}>
            {goal.name}
          </Text>
          <View style={styles.goalMetaRow}>
            <View style={[styles.goalStatusPill, { borderColor: accent }]}>
              <Text style={[styles.goalStatusLabel, { color: accent }]}>
                {goalPacingLabel(progress)}
              </Text>
            </View>
            <Text style={styles.goalLedgerText} numberOfLines={1}>
              {progress.linkedLedgerName ?? 'Link an account'}
            </Text>
          </View>
        </View>
        <Text style={[styles.goalPercent, { color: accent }]}>
          {Math.round(Math.max(percent, 0) * 100)}%
        </Text>
      </View>

      <View style={styles.budgetBarTrack}>
        <View
          style={[
            styles.budgetBarFill,
            { width: fillWidth, backgroundColor: accent },
          ]}
        />
      </View>

      <View style={styles.goalAmountRow}>
        <Text style={styles.budgetMetaPrimary}>
          {formatGoalMoney(saved, progress.currencySymbol)} of{' '}
          {formatGoalMoney(goal.targetAmount, progress.currencySymbol)}
        </Text>
        <Text
          style={[
            styles.budgetMetaSecondary,
            { color: remaining <= 0 ? colors.rust : colors.stone500 },
          ]}
        >
          {remaining <= 0
            ? 'Ready to complete'
            : `${formatGoalMoney(remaining, progress.currencySymbol)} left`}
        </Text>
      </View>

      <View style={styles.goalDetailRow}>
        <Text style={styles.goalDetailText}>{deadlineLabel(progress)}</Text>
        {suggestedMonthly > 0 ? (
          <Text style={styles.goalDetailText}>
            {formatGoalMoney(suggestedMonthly, progress.currencySymbol)} / month
          </Text>
        ) : null}
      </View>

      {progress.linkedLedgerArchived ? (
        <Text style={styles.budgetWarning}>Linked account archived.</Text>
      ) : null}
      {!goal.ledgerId ? (
        <Text style={styles.budgetWarning}>Link an account to start tracking.</Text>
      ) : null}
      {progress.currencyMismatch ? (
        <Text style={[styles.budgetWarning, { color: colors.clay }]}>
          Account currency changed. Re-edit this goal.
        </Text>
      ) : null}

      {completeReady ? (
        <Pressable
          onPress={(event: any) => {
            event?.stopPropagation?.();
            onMarkComplete();
          }}
          style={styles.goalCompleteButton}
        >
          <CheckCircle2 size={14} color={colors.paper} />
          <Text style={styles.goalCompleteButtonLabel}>Mark complete</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

function CompletedGoalsSheet({
  visible,
  goals,
  onClose,
  onPick,
}: {
  visible: boolean;
  goals: GoalProgress[];
  onClose: () => void;
  onPick: (goal: Goal) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SheetModal visible={visible} onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <Pressable style={styles.modalBackdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>Completed goals</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={20} color={colors.stone500} />
            </Pressable>
          </View>
          {goals.length === 0 ? (
            <Text style={styles.archivedEmpty}>No completed goals yet.</Text>
          ) : (
            <View style={{ gap: 10 }}>
              {goals.map((progress) => (
                <Pressable
                  key={progress.goal.id}
                  onPress={() => onPick(progress.goal)}
                  style={styles.completedGoalRow}
                >
                  <CheckCircle2 size={16} color={colors.rust} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.archivedRowName}>{progress.goal.name}</Text>
                    <Text style={styles.archivedRowMeta}>
                      {formatGoalMoney(progress.saved, progress.currencySymbol)} saved
                      {progress.goal.completedAt
                        ? ` - completed ${new Date(progress.goal.completedAt).toLocaleDateString()}`
                        : ''}
                    </Text>
                  </View>
                  <Pencil size={14} color={colors.stone500} />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </View>
    </SheetModal>
  );
}

const createStyles = (colors: any) =>
  createLookStyles(colors, {
    accountHero: {
      backgroundColor: colors.cream,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      padding: 22,
    },
    accountHeroLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft },
    accountHeroBalance: { fontFamily: fonts.display, fontSize: 44, lineHeight: 56, marginTop: 2, color: colors.ink },
    accountHeroMeta: { fontFamily: fonts.body, fontSize: 13, color: colors.stone500, marginTop: 6 },
    dayLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.stone500, marginTop: 10, marginBottom: 8 },
    moreButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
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
    archivedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 14,
      borderRadius: 14,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    archivedRowName: {
      fontFamily: fonts.displayLight,
      fontSize: 16,
      color: colors.ink,
    },
    archivedRowMeta: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.stone500,
      marginTop: 2,
    },
    archivedEmpty: {
      fontFamily: fonts.body,
      fontSize: 13,
      color: colors.stone500,
      textAlign: 'center',
      paddingVertical: 16,
    },
    budgetEmpty: {
      backgroundColor: colors.cream,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      borderStyle: 'dashed',
      padding: 18,
      gap: 6,
      alignItems: 'flex-start',
    },
    budgetEmptyTitle: {
      fontFamily: fonts.displayLight,
      fontSize: 18,
      color: colors.ink,
      marginTop: 4,
    },
    budgetEmptyCopy: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.stone500,
    },
    budgetAddRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      minHeight: 44,
      borderRadius: 14,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      borderStyle: 'dashed',
      alignSelf: 'flex-start',
    },
    budgetAddLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      color: colors.rust,
    },
    budgetCard: {
      backgroundColor: colors.cream,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      padding: 14,
      gap: 10,
    },
    budgetCardHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    budgetCardTitleGroup: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
    },
    budgetCategoryDot: { width: 9, height: 9, borderRadius: 5 },
    budgetCardTitle: {
      fontFamily: fonts.displayMedium,
      fontSize: 16,
      color: colors.ink,
    },
    budgetLedgerPill: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
      borderWidth: 1,
    },
    budgetLedgerPillLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      letterSpacing: 0.6,
      color: colors.stone600,
    },
    budgetStatusLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      letterSpacing: 0.5,
    },
    budgetBarTrack: {
      height: 6,
      borderRadius: 999,
      backgroundColor: colors.chip,
      overflow: 'hidden',
    },
    budgetBarFill: {
      height: '100%',
      borderRadius: 999,
    },
    budgetMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    budgetMetaPrimary: {
      fontFamily: fonts.bodyMedium,
      fontSize: 13,
      color: colors.ink,
    },
    budgetMetaSecondary: {
      fontFamily: fonts.body,
      fontSize: 12,
    },
    budgetWarning: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.stone500,
      fontStyle: 'italic',
    },
    goalEmpty: {
      backgroundColor: colors.cream,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      borderStyle: 'dashed',
      padding: 18,
      gap: 6,
      alignItems: 'flex-start',
    },
    goalCard: {
      backgroundColor: colors.cream,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      padding: 14,
      gap: 10,
    },
    goalHead: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
    },
    goalTitle: {
      fontFamily: fonts.displayMedium,
      fontSize: 17,
      color: colors.ink,
      lineHeight: 22,
    },
    goalMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 6,
    },
    goalStatusPill: {
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    goalStatusLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      letterSpacing: 0.6,
      textTransform: 'uppercase',
    },
    goalLedgerText: {
      flexShrink: 1,
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.stone500,
    },
    goalPercent: {
      fontFamily: fonts.displayLight,
      fontSize: 22,
    },
    goalAmountRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    goalDetailRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 8,
      flexWrap: 'wrap',
    },
    goalDetailText: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.stone500,
    },
    goalCompleteButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 11,
      borderRadius: 999,
      backgroundColor: colors.rust,
      marginTop: 2,
    },
    goalCompleteButtonLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      color: colors.paper,
    },
    completedGoalsFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      marginTop: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.chip,
    },
    completedGoalsFooterLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      color: colors.stone500,
    },
    completedGoalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 14,
      borderRadius: 14,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    entryTabs: {
      flexDirection: 'row',

      padding: 4,
      backgroundColor: colors.chip,
      borderRadius: 999,
    },
    entryTab: {
      flexGrow: 1,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 10,
      borderRadius: 999,
    },
    entryTabLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
    },
    list: {
      backgroundColor: colors.cream,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      paddingHorizontal: 14,
    },
    modalRoot: { flex: 1, justifyContent: 'flex-end' },
    modalBackdrop: { ...StyleSheet.absoluteFillObject },
    sheet: {
      backgroundColor: colors.cream,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      padding: 24,
      paddingBottom: 32,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      gap: 18,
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
    },
    sheetTitle: {
      fontFamily: fonts.displayLight,
      fontSize: 22,
      color: colors.ink,
    },
  });
