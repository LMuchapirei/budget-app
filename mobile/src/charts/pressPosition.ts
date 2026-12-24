import type { GestureResponderEvent } from 'react-native';

/**
 * Which of `count` points a press landed on, or null when the press carries no
 * position, as with a keyboard or screen reader activation.
 */
export function pressedIndex(
  { nativeEvent }: GestureResponderEvent,
  left: number,
  step: number,
  count: number,
  mode: 'nearest' | 'within',
): number | null {
  // Browsers report offsetX instead of locationX.
  const x = nativeEvent.locationX ?? (nativeEvent as unknown as { offsetX?: number }).offsetX;
  const position = ((x ?? NaN) - left) / step;
  if (!Number.isFinite(position)) return null;
  const index = mode === 'nearest' ? Math.round(position) : Math.floor(position);
  return Math.min(count - 1, Math.max(0, index));
}
