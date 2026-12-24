import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import { useBudget } from '../../context/BudgetContext';
import { fileErrorMessage, readUpdateFile } from '../../services/sharedBudgets/files';
import { hasNews } from '../../services/sharedBudgets/model';
import { storage } from '../../services/storage';
import type { SharedBudgetCore } from '../../types';

/** A budget update opened from WhatsApp or another app, until it is dismissed. */
export function useOpenedUpdate() {
  const { loading, sharedBudgets, shareProfile } = useBudget();
  const [url, setUrl] = useState<{ value: string; coldStart: boolean } | null>(null);
  const [update, setUpdate] = useState<SharedBudgetCore | null>(null);
  const known = useRef({ sharedBudgets, shareProfile });
  known.current = { sharedBudgets, shareProfile };

  useEffect(() => {
    const accept = (value: string | null, coldStart: boolean) => {
      if (value && /^(content|file):/.test(value)) setUrl({ value, coldStart });
    };
    Linking.getInitialURL()
      .then((value) => accept(value, true))
      .catch(() => undefined);
    const subscription = Linking.addEventListener('url', (event) => accept(event.url, false));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!url || loading) return;
    let cancelled = false;
    (async () => {
      // Android hands the last opened file over again whenever it restarts the
      // app from the recent apps list. Stay quiet unless it holds something new.
      const replay =
        url.coldStart &&
        Platform.OS === 'android' &&
        (await storage.getLastOpenedUpdate()) === url.value;
      await storage.setLastOpenedUpdate(url.value);
      try {
        const incoming = await readUpdateFile(url.value);
        const local = known.current.sharedBudgets.find((s) => s.id === incoming.id);
        if (cancelled) return;
        if (replay && local && !hasNews(local, incoming, known.current.shareProfile?.id)) return;
        setUpdate(incoming);
      } catch (error) {
        if (!cancelled && !replay) Alert.alert('Can’t open this file', fileErrorMessage(error));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url, loading]);

  return { update, clearUpdate: () => setUpdate(null) };
}
