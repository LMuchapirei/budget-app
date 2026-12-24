import { StyleSheet } from 'react-native';
import type { Look } from './services/storage';
import { fonts } from './theme';

type AnyStyle = Record<string, any>;

const TAPPABLE = /(chip|tab|btn|button|segment|secondaryAction|proofAdd)$/i;
/** Labels that only look like buttons. */
const NOT_TAPPABLE = /^(detected|status|insight)/i;
const FIGURE = /(value|amount|percent|figure|money|delta|sign|input)/i;

/** One style in the modern look: plain labels, readable sizes, buttons big enough to tap. */
export function modernStyle(name: string, style: AnyStyle): AnyStyle {
  const next = { ...style };
  if (typeof next.fontSize === 'number') {
    if (next.textTransform === 'uppercase') {
      next.textTransform = 'none';
      next.letterSpacing = 0;
      next.fontSize = Math.max(13, next.fontSize);
    }
    const isTitle = [fonts.display, fonts.displayLight, fonts.displayMedium].includes(next.fontFamily);
    if (isTitle && next.fontSize <= 26 && !FIGURE.test(name)) {
      next.fontFamily = fonts.bodySemibold;
      next.fontSize = next.fontSize >= 20 ? 19 : 15;
    }
    next.fontSize = next.fontSize < 13 ? Math.min(13, next.fontSize + 2) : next.fontSize;
    if (typeof next.lineHeight === 'number') {
      next.lineHeight = Math.max(next.lineHeight, Math.round(next.fontSize * 1.35));
    }
  } else if (TAPPABLE.test(name) && !NOT_TAPPABLE.test(name) && next.height === undefined) {
    next.minHeight = Math.max(44, next.minHeight ?? 0);
    if (next.flexDirection === 'row') {
      next.alignItems ??= 'center';
    } else {
      next.justifyContent ??= 'center';
      next.alignItems ??= 'center';
    }
  }
  return next;
}

/**
 * `StyleSheet.create` for screens shared by both looks. Styles are written for
 * the classic look, and adjusted here for the modern one. `colors` carries the
 * look, so styles built from it are rebuilt when it changes.
 */
export function createLookStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  colors: { _look?: Look },
  styles: T & StyleSheet.NamedStyles<any>,
): T {
  if (colors._look === 'classic') return StyleSheet.create(styles);
  return StyleSheet.create(
    Object.fromEntries(Object.entries(styles).map(([name, style]) => [name, modernStyle(name, style as AnyStyle)])) as T &
      StyleSheet.NamedStyles<any>,
  );
}
