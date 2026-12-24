import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, ImagePlus, Plus, X } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';
import { createLookStyles } from '../../lookStyles';
import { persistEvidenceImage } from '../../services/paymentEvidenceFiles';
import { fonts } from '../../theme';
import { MAX_LABEL, MAX_OWN_FIELDS, isOwnField, ownFieldKey, type DetailField } from '../../utils/entryDetails';
import { Field } from './AddCategorySheet';

interface DetailFieldsProps {
  fields: DetailField[];
  values: Record<string, string>;
  /** What was typed last time, shown until something else is. */
  hints: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onAdd: (key: string) => void;
  onRemove: (key: string) => void;
  /** Set for electricity: reads a pasted message, and says whether it found a token. */
  onPasteMessage?: (text: string) => boolean;
}

/** The few boxes that suit this kind of entry, and any the person adds. All can stay empty. */
export function DetailFields({ fields, values, hints, onChange, onAdd, onRemove, onPasteMessage }: DetailFieldsProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const newKey = ownFieldKey(label, fields);
  const [message, setMessage] = useState('');
  const [notRead, setNotRead] = useState(false);
  const add = () => {
    if (!newKey) return;
    onAdd(newKey);
    setLabel('');
    setAdding(false);
  };

  const adder = adding ? (
    <View style={styles.adder}>
      <TextInput
        accessibilityLabel="Name of the new field"
        value={label}
        onChangeText={setLabel}
        autoFocus
        maxLength={MAX_LABEL}
        placeholder="Name it, e.g. Shop or Colour"
        placeholderTextColor={colors.stone400}
        returnKeyType="done"
        onSubmitEditing={add}
        style={[styles.input, { flex: 1 }]}
      />
      <Pressable
        accessibilityRole="button"
        disabled={!newKey}
        onPress={add}
        style={[styles.photoButton, !newKey && { opacity: 0.45 }]}
      >
        <Text style={styles.photoLabel}>Add</Text>
      </Pressable>
    </View>
  ) : fields.filter((f) => isOwnField(f.key)).length < MAX_OWN_FIELDS ? (
    <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={styles.addLink}>
      <Plus size={16} color={colors.rust} />
      <Text style={styles.photoLabel}>Add a field</Text>
    </Pressable>
  ) : null;

  if (fields.length === 0) return adder;
  return (
    <View style={styles.panel}>
      <Text style={styles.heading}>Details, if you have them</Text>
      {onPasteMessage ? (
        <View style={{ gap: 6 }}>
          <TextInput
            accessibilityLabel="Paste the token message"
            value={message}
            onChangeText={(text) => {
              const read = onPasteMessage(text);
              setMessage(read ? '' : text);
              // Typing a few letters is not a failed paste.
              setNotRead(!read && text.trim().length > 20);
            }}
            placeholder="Paste the token SMS here to fill these in"
            placeholderTextColor={colors.stone400}
            multiline
            style={styles.paste}
          />
          {notRead ? <Text style={styles.pasteNote}>No 20-digit token found in that message.</Text> : null}
        </View>
      ) : null}
      {fields.map(({ key, label: name, numeric }) => (
        <Field key={key} label={name}>
          <View style={styles.adder}>
          <TextInput
            accessibilityLabel={name}
            value={values[key] ?? ''}
            placeholder={hints[key] ? `Last time: ${hints[key]}` : undefined}
            placeholderTextColor={colors.stone400}
            onChangeText={(text) => onChange(key, text)}
            keyboardType={numeric ? 'decimal-pad' : 'default'}
            autoCorrect={false}
            style={[styles.input, { flex: 1 }]}
          />
          {isOwnField(key) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${name}`}
              onPress={() => onRemove(key)}
              hitSlop={12}
            >
              <X size={16} color={colors.stone500} />
            </Pressable>
          ) : null}
          </View>
        </Field>
      ))}
      {adder}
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
    adder: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    addLink: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, minHeight: 44 },
    paste: {
      minHeight: 48,
      maxHeight: 110,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.stone400,
      fontFamily: fonts.body,
      fontSize: 14,
      color: colors.ink,
    },
    pasteNote: { fontFamily: fonts.body, fontSize: 13, color: colors.clay },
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
