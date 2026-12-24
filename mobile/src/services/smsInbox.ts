import { requireOptionalNativeModule } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';

export interface InboxMessage {
  sender: string;
  body: string;
  /** Milliseconds since 1970. */
  receivedAt: number;
}

interface SmsInboxModule {
  readInbox(sinceMs: number, limit: number): Promise<InboxMessage[]>;
}

const MAX_MESSAGES = 2000;
const native = Platform.OS === 'android' ? requireOptionalNativeModule<SmsInboxModule>('SmsInbox') : null;

/** iOS never lets an app read messages, so this is Android only. */
export const canReadSms = native !== null;

export type SmsPermission = 'granted' | 'denied' | 'blocked';

export async function requestSmsPermission(): Promise<SmsPermission> {
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_SMS);
  if (result === PermissionsAndroid.RESULTS.GRANTED) return 'granted';
  return result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied';
}

export async function readRecentSms(days: number): Promise<InboxMessage[]> {
  if (!native) return [];
  return native.readInbox(Date.now() - days * 86400000, MAX_MESSAGES);
}
