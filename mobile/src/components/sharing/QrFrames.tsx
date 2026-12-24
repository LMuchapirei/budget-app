import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useTheme } from '../../context/ThemeContext';
import { fonts } from '../../theme';

// The pace varies on purpose. At a fixed pace a slow scanner can fall into step
// with the cycle and keep seeing the same code.
const frameDelay = () => 250 + Math.random() * 250;

/** Shows one QR code, or cycles through several when the budget needs them. */
export function QrFrames({ frames, size }: { frames: string[]; size: number }) {
  const { colors } = useTheme();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
    if (frames.length < 2) return;
    let timer: ReturnType<typeof setTimeout>;
    const queue = () => {
      timer = setTimeout(() => {
        setIndex((i) => (i + 1) % frames.length);
        queue();
      }, frameDelay());
    };
    queue();
    return () => clearTimeout(timer);
  }, [frames]);

  return (
    <View style={styles.wrap}>
      {/* Always dark on white: many cameras can't read inverted codes. */}
      <View style={styles.card} accessible accessibilityLabel="QR code for this shared budget">
        <QRCode
          value={frames[index] ?? frames[0]}
          size={size}
          ecl="L"
          quietZone={12}
          color="#000000"
          backgroundColor="#FFFFFF"
        />
      </View>
      {frames.length > 1 ? (
        <Text style={[styles.caption, { color: colors.stone500 }]}>
          {frames.length} codes, changing automatically. Keep both phones steady until the scan
          finishes.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 12 },
  card: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  caption: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
