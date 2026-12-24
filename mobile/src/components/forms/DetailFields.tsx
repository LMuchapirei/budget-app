import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, ImagePlus, X } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';
import { createLookStyles } from '../../lookStyles';
import { persistEvidenceImage } from '../../services/paymentEvidenceFiles';
import { fonts } from '../../theme';
import type { DetailField } from '../../utils/entryDetails';
import { Field } from './AddCategorySheet';

interface DetailFieldsProps {
  fields: DetailField[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
}

/** The few boxes that suit this kind of entry. All of them can stay empty. */
export function DetailFields({ fields, values, onChange }: DetailFieldsProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.panel}>
      <Text style={styles.heading}>Details, if you have them</Text>
      {fields.map(({ key, label, numeric }) => (
        <Field key={key} label={label}>
          <TextInput
            accessibilityLabel={label}
            value={values[key] ?? ''}
            onChangeText={(text) => onChange(key, text)}
            keyboardType={numeric ? 'decimal-pad' : 'default'}
            autoCorrect={false}
            style={styles.input}
          />
        </Field>
      ))}
    </View>
  );
}

/** A note and a photo, for any entry. */
export function NoteAndPhoto({
  note,
  onChangeNote,
  photoUri,
  onChangePhoto,
}: {
  note: string;
  onChangeNote: (note: string) => void;
  photoUri?: string;
  onChangePhoto: (uri?: string) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [busy, setBusy] = useState(false);

  const add = async (from: 'camera' | 'library') => {
    setBusy(true);
    try {
      if (from === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Camera is off', 'Allow camera access in your phone settings to photograph a receipt.');
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
      const result =
        from === 'camera'
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled && result.assets[0]) onChangePhoto(await persistEvidenceImage(result.assets[0].uri));
    } catch {
      Alert.alert('Photo not added', 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Field label="Note (optional)">
        <TextInput
          accessibilityLabel="Note"
          value={note}
          onChangeText={onChangeNote}
          placeholder="Only for you"
          placeholderTextColor={colors.stone400}
          multiline
          style={styles.input}
        />
      </Field>
      <Field label="Receipt photo (optional)">
        {photoUri ? (
          <View style={styles.photoRow}>
            <Image source={{ uri: photoUri }} style={styles.thumb} accessibilityLabel="Receipt photo" />
            <Pressable accessibilityRole="button" onPress={() => onChangePhoto(undefined)} style={styles.photoButton}>
              <X size={16} color={colors.clay} />
              <Text style={[styles.photoLabel, { color: colors.clay }]}>Remove</Text>
            </Pressable>
          </View>
        ) : busy ? (
          <ActivityIndicator color={colors.rust} style={{ alignSelf: 'flex-start', height: 44 }} />
        ) : (
          <View style={styles.photoRow}>
            <Pressable accessibilityRole="button" onPress={() => add('camera')} style={styles.photoButton}>
              <Camera size={16} color={colors.rust} />
              <Text style={styles.photoLabel}>Take photo</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => add('library')} style={styles.photoButton}>
              <ImagePlus size={16} color={colors.rust} />
              <Text style={styles.photoLabel}>Choose photo</Text>
            </Pressable>
          </View>
        )}
      </Field>
    </>
  );
}

const createStyles = (colors: any) =>
  createLookStyles(colors, {
    panel: {
      gap: 14,
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      backgroundColor: colors.paper,
    },
    heading: { fontFamily: fonts.displayMedium, fontSize: 15, color: colors.ink },
    input: {
      fontFamily: fonts.body,
      fontSize: 15,
      paddingVertical: 6,
      borderBottomWidth: 1,
      borderBottomColor: 'rgba(139,90,60,0.2)',
      color: colors.ink,
    },
    photoRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 4 },
    photoButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 22,
      backgroundColor: colors.chip,
    },
    photoLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.rust },
    thumb: { width: 72, height: 72, borderRadius: 12, backgroundColor: colors.chip },
  });
