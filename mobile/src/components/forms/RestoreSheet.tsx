import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useBudget } from '../../context/BudgetContext';
import { useReload } from '../../context/ReloadContext';
import { useTheme } from '../../context/ThemeContext';
import { restoreBackup } from '../../services/backup';
import { pickBackup } from '../../services/backup/files';
import type { ParsedBackup } from '../../services/backup/format';
import { BackupError, parseBackup } from '../../services/backup/format';
import { storage } from '../../services/storage';
import { fonts } from '../../theme';
import { createLookStyles } from '../../lookStyles';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function RestoreSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { transactions } = useBudget();
  const reload = useReload();
  const [backup, setBackup] = useState<ParsedBackup | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setBackup(null);
    setError(null);
  }, [visible]);

  const run = async (task: () => Promise<void>, failure: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof BackupError ? e.message : failure);
    } finally {
      setBusy(false);
    }
  };

  const choose = () =>
    run(async () => {
      const content = await pickBackup();
      if (content !== null) setBackup(parseBackup(content));
    }, 'That file could not be opened. Save it to your phone and try again.');

  const restore = () =>
    run(async () => {
      if (!backup) return;
      await restoreBackup(backup);
      await storage.setOnboardedAt(new Date().toISOString());
      onClose();
      reload();
      Alert.alert('Backup restored', 'You can undo this in Settings, under Data.');
    }, 'The backup could not be restored. Nothing on this phone was changed.');

  const button = (label: string, onPress: () => void, quiet = false) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.button, quiet && { backgroundColor: colors.chip }]}
    >
      <Text style={[styles.buttonLabel, quiet && { color: colors.inkSoft }]}>{label}</Text>
    </Pressable>
  );

  const renderPreview = ({ data, photos, exportedAt, skipped }: ParsedBackup) => {
    const photoCount = Object.keys(photos).length;
    const dates = data.transactions.map((t) => t.date).sort();
    const pretty = (iso: string) =>
      new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    return (
      <>
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>
            {exportedAt ? `Backup from ${pretty(exportedAt)}` : 'Backup'}
          </Text>
          <Text style={styles.copy}>
            {plural(data.transactions.length, 'entry', 'entries')}
            {dates.length > 0 ? `, ${pretty(dates[0])} to ${pretty(dates[dates.length - 1])}` : ''}
          </Text>
          <Text style={styles.copy}>
            {plural(data.ledgers.length, 'account')}, {plural(data.budgets.length, 'budget')},{' '}
            {plural(data.goals.length, 'goal')}, {plural(photoCount, 'receipt photo')}
          </Text>
          {skipped > 0 ? (
            <Text style={styles.warning}>
              {plural(skipped, 'damaged record')} will be left out.
            </Text>
          ) : null}
        </View>
        <Text style={styles.copy}>
          {transactions.length > 0
            ? `This replaces everything in the app now, including your ${plural(transactions.length, 'entry', 'entries')}. You can undo it afterwards in Settings.`
            : 'Everything in the backup will be added to this phone.'}
        </Text>
        {button(transactions.length > 0 ? 'Replace and restore' : 'Restore backup', restore)}
        {button('Choose a different file', choose, true)}
      </>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <Pressable style={styles.modalBackdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>Restore a backup</Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close">
              <X size={20} color={colors.stone500} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: 14 }}>
            {error ? (
              <Text style={styles.warning} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            {busy ? (
              <ActivityIndicator color={colors.rust} style={{ paddingVertical: 32 }} />
            ) : backup ? (
              renderPreview(backup)
            ) : (
              <>
                <Text style={styles.copy}>
                  Choose a file made with “Export full backup”. Its name starts with
                  homwe-backup, or the-budget-backup on older ones. You will see what is in it before anything changes.
                </Text>
                {button('Choose backup file', choose)}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: any) =>
  createLookStyles(colors, {
    modalRoot: { flex: 1, justifyContent: 'flex-end' },
    modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
    sheet: {
      backgroundColor: colors.cream,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      padding: 24,
      paddingBottom: 32,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      gap: 18,
      maxHeight: '92%',
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 44,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.chip,
      marginTop: -8,
    },
    sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    sheetTitle: { fontFamily: fonts.displayLight, fontSize: 22, color: colors.ink },
    panel: {
      gap: 6,
      padding: 14,
      borderRadius: 16,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    panelTitle: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
    copy: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.stone500 },
    warning: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 19, color: colors.clay },
    button: { backgroundColor: colors.ink, paddingVertical: 14, borderRadius: 999, alignItems: 'center' },
    buttonLabel: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.paper },
  });
