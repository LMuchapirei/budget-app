import { useEffect, useState } from 'react';
import { onSharedText } from '../../services/sharedText';

/** Text sent from an email or message app, until it is dismissed. */
export function useSharedText() {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => onSharedText(setText), []);
  return { text, clearText: () => setText(null) };
}
