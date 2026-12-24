import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import type { SharedBudgetCore } from '../../types';
import { ShareCodeError, decodeFile, encodeFile } from './codec';

const MAX_FILE_BYTES = 1024 * 1024;
const outbox = () => `${FileSystem.cacheDirectory}shared-updates/`;

/** Sent files stay in the cache until the next one, as the other app may still be reading. */
export async function clearUpdateFiles(): Promise<void> {
  await FileSystem.deleteAsync(outbox(), { idempotent: true });
}

/** Offer the update to WhatsApp or any other app that can send a file. */
export async function sendUpdateFile(shared: SharedBudgetCore, sender: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new ShareCodeError('This phone can’t send files. Use the QR code instead.');
  }
  await clearUpdateFiles();
  await FileSystem.makeDirectoryAsync(outbox(), { intermediates: true });
  const label = `${shared.name} budget from ${sender}`.replace(/[^\p{L}\p{N} ]+/gu, '').trim();
  const uri = `${outbox()}${encodeURIComponent(label || 'Budget update')}.json`;
  await FileSystem.writeAsStringAsync(uri, encodeFile(shared));
  await Sharing.shareAsync(uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: `Send your ${shared.name} budget update`,
  });
}

/** Read an update another app handed us: file:// on iOS, content:// on Android. */
export async function readUpdateFile(uri: string): Promise<SharedBudgetCore> {
  // Android can only read another app's file by copying it first.
  const copy = `${FileSystem.cacheDirectory}incoming-update-${Date.now()}.json`;
  try {
    await FileSystem.copyAsync({ from: uri, to: copy });
    const info = await FileSystem.getInfoAsync(copy);
    if (!info.exists || info.size > MAX_FILE_BYTES) {
      throw new ShareCodeError('That file is not a shared budget update.');
    }
    return decodeFile(await FileSystem.readAsStringAsync(copy));
  } finally {
    await FileSystem.deleteAsync(copy, { idempotent: true }).catch(() => undefined);
    // iOS leaves its own copy of every opened file in our Inbox folder. The path
    // may start with /private, so it can't be compared with documentDirectory.
    if (/^file:.*\/Documents\/Inbox\/[^/]+$/.test(uri)) {
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
    }
  }
}

/** Let the user find the file themselves. Null when they cancel. */
export async function pickUpdateFile(): Promise<SharedBudgetCore | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled) return null;
  const { uri } = result.assets[0];
  try {
    return await readUpdateFile(uri);
  } finally {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  }
}

export const fileErrorMessage = (error: unknown) =>
  error instanceof ShareCodeError
    ? error.message
    : 'That file could not be opened. Save it to your phone, then use “Join a shared budget” to open it.';
