import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import type { Look } from '../services/storage';
import { fonts } from '../theme';

const LOOKS: { id: Look; name: string; about: string }[] = [
  { id: 'modern', name: 'Modern', about: 'What’s left to spend first. Bigger and simpler.' },
  { id: 'classic', name: 'Classic', about: 'Every figure on one page, journal style.' },
];

export function LookPicker() {
  const { colors, look, setLook } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const bar = (width: `${number}%`, height: number, color: string) => (
    <View style={{ width, height, borderRadius: Math.min(4, height / 2), backgroundColor: color }} />
  );

  return (
    <View style={styles.row}>
      {LOOKS.map(({ id, name, about }) => {
        const active = look === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            accessibilityLabel={`${name} look. ${about}`}
            onPress={() => setLook(id)}
            style={[styles.card, active && { borderColor: colors.rust }]}
          >
            <View style={styles.preview}>
              {id === 'modern' ? (
                <>
                  {bar('45%', 7, colors.ink)}
                  {bar('100%', 26, colors.ink)}
                  {bar('100%', 9, colors.chip)}
                  {bar('100%', 9, colors.chip)}
                </>
              ) : (
                <>
                  {bar('60%', 9, colors.rust)}
                  {bar('100%', 1, colors.rust)}
                  <View style={styles.pair}>
                    {bar('48%', 14, colors.chip)}
                    {bar('48%', 14, colors.chip)}
                  </View>
                  {bar('100%', 5, colors.chip)}
                  {bar('100%', 5, colors.chip)}
                  {bar('75%', 5, colors.chip)}
                </>
              )}
            </View>
            <View style={styles.nameRow}>
              <Text style={styles.name}>{name}</Text>
              {active ? <Check size={16} color={colors.rust} strokeWidth={3} /> : null}
            </View>
            <Text style={styles.about}>{about}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 10 },
    card: { flex: 1, padding: 12, borderRadius: 18, borderWidth: 2, borderColor: colors.borderSoft, backgroundColor: colors.paper },
    preview: { height: 76, gap: 5, padding: 8, borderRadius: 10, backgroundColor: colors.cream, overflow: 'hidden' },
    pair: { flexDirection: 'row', justifyContent: 'space-between' },
    nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
    name: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
    about: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.stone500, marginTop: 2 },
  });
