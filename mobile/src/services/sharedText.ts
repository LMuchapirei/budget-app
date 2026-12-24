import type { NativeModule } from 'expo';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

type SharedTextEvents = { onSharedText: (event: { text: string }) => void };
declare class SharedTextModule extends NativeModule<SharedTextEvents> {
  takeInitialText(): string | null;
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<SharedTextModule>('SharedText') : null;

/** Whether text can be sent here from other apps. Android only for now. */
export const canReceiveText = native !== null;

/** Calls back with text sent from another app, including what opened this one. */
export function onSharedText(callback: (text: string) => void): () => void {
  if (!native) return () => undefined;
  const subscription = native.addListener('onSharedText', ({ text }) => callback(text));
  const initial = native.takeInitialText();
  if (initial) callback(initial);
  return () => subscription.remove();
}
