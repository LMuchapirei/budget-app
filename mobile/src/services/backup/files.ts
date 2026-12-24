import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { EVIDENCE_DIR } from '../paymentEvidenceFiles';
import { BackupError } from './format';

/** Everything here touches the phone's file system. The rules live elsewhere. */

const MAX_BACKUP_BYTES = 60 * 1024 * 1024;
const EXPORT_DIR = `${FileSystem.cacheDirectory}exports/`;
const SAFETY_COPY = `${FileSystem.documentDirectory}before-restore.json`;

export async function clearExports(): Promise<void> {
  await FileSystem.deleteAsync(EXPORT_DIR, { idempotent: true });
  // Earlier versions left every export in the app's documents.
  const root = FileSystem.documentDirectory;
  if (!root) return;
  const names = await FileSystem.readDirectoryAsync(root);
  await Promise.all(
    names
      .filter((name) => /^(the-budget|homwe)-(backup|transactions)-.*\.(json|csv)$/.test(name))
      .map((name) => FileSystem.deleteAsync(`${root}${name}`, { idempotent: true })),
  );
}

export async function shareExport(
  filename: string,
  content: string,
  type: { mimeType: string; UTI: string; dialogTitle: string },
): Promise<{ shared: boolean; uri: string; filename: string }> {
  await clearExports();
  await FileSystem.makeDirectoryAsync(EXPORT_DIR, { intermediates: true });
  const uri = `${EXPORT_DIR}${filename}`;
  await FileSystem.writeAsStringAsync(uri, content);
  const shared = await Sharing.isAvailableAsync();
  if (shared) await Sharing.shareAsync(uri, type);
  return { shared, uri, filename };
}

/** The text of a file the user picks, or null when they cancel. */
export async function pickBackup(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled) return null;
  const { uri } = result.assets[0];
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || info.size > MAX_BACKUP_BYTES) {
      throw new BackupError('That file is not a backup from Homwe.');
    }
    return await FileSystem.readAsStringAsync(uri);
  } finally {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
  }
}

export const saveSafetyCopy = (content: string) => FileSystem.writeAsStringAsync(SAFETY_COPY, content);
export const deleteSafetyCopy = () => FileSystem.deleteAsync(SAFETY_COPY, { idempotent: true });
export const hasSafetyCopy = async () => (await FileSystem.getInfoAsync(SAFETY_COPY)).exists;
export const readSafetyCopy = () => FileSystem.readAsStringAsync(SAFETY_COPY);

export async function readPhoto(uri: string): Promise<string | null> {
  try {
    return await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  } catch {
    return null;
  }
}

export async function writePhoto(name: string, base64: string): Promise<string> {
  await FileSystem.makeDirectoryAsync(EVIDENCE_DIR, { intermediates: true });
  const uri = `${EVIDENCE_DIR}${name}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  return uri;
}

/** A photo already on this phone, as opposed to a path from another one. */
export async function isLocalPhoto(uri: string): Promise<boolean> {
  return uri.startsWith(EVIDENCE_DIR) && (await FileSystem.getInfoAsync(uri)).exists;
}

export async function deletePhotosExcept(keep: Set<string>): Promise<void> {
  if (!(await FileSystem.getInfoAsync(EVIDENCE_DIR)).exists) return;
  const names = await FileSystem.readDirectoryAsync(EVIDENCE_DIR);
  await Promise.all(
    names
      .map((name) => `${EVIDENCE_DIR}${name}`)
      .filter((uri) => !keep.has(uri))
      .map((uri) => FileSystem.deleteAsync(uri, { idempotent: true })),
  );
}
