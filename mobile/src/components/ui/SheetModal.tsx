import React, { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { useTheme } from '../../context/ThemeContext';

/** How many sheets are open underneath. */
const Depth = createContext(0);

const OPEN_MS = 280;
const CLOSE_MS = 180;
/**
 * iOS will not show a second sheet while the first is still on screen, and some
 * sheets open the next one straight away. So there a closing sheet goes at once.
 */
const SLIDES_AWAY = Platform.OS !== 'ios';

interface SheetModalProps {
  visible?: boolean;
  onRequestClose: () => void;
  children: React.ReactNode;
}

/**
 * What every bottom sheet opens in. The shade fades while the sheet, always
 * solid, slides. The built-in animations move or fade the two together, which
 * drags the shade up the screen or lets the page show through the sheet.
 */
export function SheetModal({ visible = true, onRequestClose, children }: SheetModalProps) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const depth = useContext(Depth);
  /** 0 is closed, 1 is open. */
  const progress = useRef(new Animated.Value(0)).current;
  const [leaving, setLeaving] = useState(false);
  // Many sheets empty themselves on closing, so keep the last content to slide away.
  const lastContent = useRef(children);
  if (visible) lastContent.current = children;
  const wasVisible = useRef(false);

  useLayoutEffect(() => {
    if (!visible && !wasVisible.current) return;
    wasVisible.current = visible;
    if (!visible && !SLIDES_AWAY) {
      progress.setValue(0);
      return;
    }
    setLeaving(!visible);
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: visible ? OPEN_MS : CLOSE_MS,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start(({ finished }) => {
      if (finished) setLeaving(false);
    });
    return () => animation.stop();
  }, [visible]);

  // `wasVisible` covers the one render between closing and the effect above.
  const closing = !visible && SLIDES_AWAY && (leaving || wasVisible.current);

  return (
    <Modal visible={visible || closing} transparent animationType="none" onRequestClose={onRequestClose}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: colors.overlay,
            // One shade is enough. A second sheet only sets the first one back a little.
            opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, depth > 0 ? 0.5 : 1] }),
          },
        ]}
      />
      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        style={[
          styles.fill,
          { transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] },
        ]}
      >
        <Depth.Provider value={depth + 1}>{lastContent.current}</Depth.Provider>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
