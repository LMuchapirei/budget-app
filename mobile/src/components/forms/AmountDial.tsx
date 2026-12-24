import React, { useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { fonts } from '../../theme';
import { plainAmount } from '../../utils/quickItems';

const STEP = 84;

interface AmountDialProps {
  /** Smallest first. */
  amounts: number[];
  /** Amount in the middle at first. It is not chosen until the dial is used. */
  startAt: number;
  value: number | null;
  symbol: string;
  onChange: (amount: number) => void;
}

/** A row of amounts: scroll one into the middle, or tap it, to choose it. */
export function AmountDial({ amounts, startAt, value, symbol, onChange }: AmountDialProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const scrollRef = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  // Only scrolling by hand chooses an amount, not the dial moving itself.
  const byHand = useRef(false);
  const lastSent = useRef<number | null>(null);

  const scrollTo = (index: number, animated: boolean) =>
    scrollRef.current?.scrollTo({ x: Math.max(0, index) * STEP, animated });

  const choose = (amount: number) => {
    if (amount === lastSent.current && amount === value) return;
    lastSent.current = amount;
    onChange(amount);
  };

  return (
    <View style={styles.root} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? (
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          snapToInterval={STEP}
          decelerationRate="fast"
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingHorizontal: (width - STEP) / 2 }}
          onContentSizeChange={() => {
            if (lastSent.current === null) scrollTo(amounts.indexOf(startAt), false);
          }}
          // Browsers report the touch but not the start of a drag.
          onTouchStart={() => {
            byHand.current = true;
          }}
          onScrollBeginDrag={() => {
            byHand.current = true;
          }}
          onScroll={(event) => {
            if (!byHand.current) return;
            const index = Math.round(event.nativeEvent.contentOffset.x / STEP);
            choose(amounts[Math.min(amounts.length - 1, Math.max(0, index))]);
          }}
          onScrollEndDrag={Keyboard.dismiss}
          onMomentumScrollEnd={() => {
            byHand.current = false;
          }}
        >
          {amounts.map((amount, index) => {
            const active = amount === value;
            return (
              <Pressable
                key={amount}
                accessibilityRole="button"
                accessibilityLabel={`Amount ${symbol}${plainAmount(amount)}`}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  byHand.current = false;
                  Keyboard.dismiss();
                  choose(amount);
                  scrollTo(index, true);
                }}
                style={styles.slot}
              >
                <View style={[styles.chip, active && styles.chipActive]}>
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.2}
                    style={[styles.label, active && styles.labelActive]}
                  >
                    {symbol}
                    {plainAmount(amount)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    // Reaches the sheet's edges, so amounts slide in from the side of the screen.
    root: { height: 44, marginTop: 14, marginHorizontal: -20 },
    slot: { width: STEP, height: 44, justifyContent: 'center', paddingHorizontal: 4 },
    chip: {
      height: 38,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 19,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      backgroundColor: colors.paper,
    },
    chipActive: { backgroundColor: colors.rust, borderColor: colors.rust },
    label: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.inkSoft },
    labelActive: { fontFamily: fonts.bodySemibold, color: colors.paper },
  });
