import { useMemo } from 'react';
import { ALL_LEDGER_ID, useBudget } from '../context/BudgetContext';

/** Everything ever recorded for the chosen account, or for all of them together. */
export function useAccountTotals() {
  const {
    activeLedger,
    activeLedgerId,
    activeLedgers,
    convertAmountToReporting,
    convertTransactionAmountToReporting,
    scopedTransactions,
  } = useBudget();

  return useMemo(() => {
    const missing = new Set<string>();
    const totals = scopedTransactions.reduce(
      (next, transaction) => {
        const conversion =
          activeLedgerId === ALL_LEDGER_ID
            ? convertTransactionAmountToReporting(transaction)
            : { amount: Number(transaction.amount), converted: true };

        if (!conversion.converted && conversion.missingCurrencyCode) {
          missing.add(conversion.missingCurrencyCode);
        }

        // Transfers move money between ledgers and must affect the running balance,
        // but they should not show up in the income / expenses breakdown.
        if (transaction.transferPairId) {
          if (transaction.type === 'income') next.transfersNet += conversion.amount;
          else next.transfersNet -= conversion.amount;
          return next;
        }

        if (transaction.type === 'income') {
          next.income += conversion.amount;
        } else {
          next.expenses += conversion.amount;
        }
        return next;
      },
      { income: 0, expenses: 0, transfersNet: 0 },
    );

    let openingTotal = 0;
    if (activeLedgerId === ALL_LEDGER_ID) {
      activeLedgers.forEach((l) => {
        const opening = Number(l.openingBalance ?? 0);
        if (!opening) return;
        const conv = convertAmountToReporting(opening, l.currencyCode);
        if (!conv.converted && conv.missingCurrencyCode) {
          missing.add(conv.missingCurrencyCode);
        }
        openingTotal += conv.amount;
      });
    } else if (activeLedger) {
      openingTotal = Number(activeLedger.openingBalance ?? 0);
    }

    return {
      income: totals.income,
      expenses: totals.expenses,
      balance: openingTotal + totals.income - totals.expenses + totals.transfersNet,
      openingBalance: openingTotal,
      missingCurrencyCodes: Array.from(missing),
    };
  }, [
    activeLedger,
    activeLedgerId,
    activeLedgers,
    convertAmountToReporting,
    convertTransactionAmountToReporting,
    scopedTransactions,
  ]);
}
