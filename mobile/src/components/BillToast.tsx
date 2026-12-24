import React from 'react';
import { useBudget } from '../context/BudgetContext';
import { Toast } from './Toast';

export interface BillNotice {
  occurrenceId: string;
  action: 'settled' | 'skipped' | 'postponed';
  title: string;
  meta: string;
}

export function BillToast({ notice, bottom, onDone }: { notice: BillNotice; bottom: number; onDone: () => void }) {
  const { clearOccurrenceStatus, undoConfirmOccurrence } = useBudget();
  return (
    <Toast
      id={`${notice.occurrenceId}-${notice.action}`}
      title={notice.title}
      meta={notice.meta}
      bottom={bottom}
      onDone={onDone}
      actions={[
        {
          label: 'Undo',
          onPress: () => {
            if (notice.action === 'settled') undoConfirmOccurrence(notice.occurrenceId);
            else clearOccurrenceStatus(notice.occurrenceId);
            onDone();
          },
        },
      ]}
    />
  );
}
