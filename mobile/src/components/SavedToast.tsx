import React from 'react';
import { useBudget } from '../context/BudgetContext';
import type { Transaction } from '../types';
import { detailKind, rememberedFields } from '../utils/entryDetails';
import { Toast } from './Toast';

interface SavedToastProps {
  transaction: Transaction;
  bottom: number;
  onEdit: () => void;
  onDone: () => void;
}

export function SavedToast({ transaction, bottom, onEdit, onDone }: SavedToastProps) {
  const { formatMoneyForLedger, ledgers, removeTransaction, transactions } = useBudget();
  const account = ledgers.find((l) => l.id === transaction.ledgerId)?.name;
  return (
    <Toast
      id={transaction.id}
      title={`${formatMoneyForLedger(transaction.amount, transaction.ledgerId)} ${transaction.description}`}
      meta={`Saved${account ? ` to ${account}` : ''}`}
      bottom={bottom}
      onDone={onDone}
      actions={[
        { label: detailKind(transaction) || rememberedFields(transaction, transactions).length > 0 ? 'Add details' : 'Edit', onPress: onEdit },
        {
          label: 'Undo',
          onPress: () => {
            removeTransaction(transaction.id);
            onDone();
          },
        },
      ]}
    />
  );
}
