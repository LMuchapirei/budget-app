import React, { useEffect, useState } from 'react';
import {
  Alert,
  View,
  Text,
  Switch,
  Pressable,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useBudget } from '../context/BudgetContext';
import { useLock } from '../context/LockContext';
import { fonts } from '../theme';
import {
  Bell,
  Check,
  ArchiveRestore,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Undo2,
  Database,
  Download,
  ExternalLink,
  FileText,
  Info,
  Moon,
  Palette,
  PanelBottom,
  LayoutTemplate,
  ShieldCheck,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  DollarSign,
  Lock,
  SunMoon,
  Type,
} from 'lucide-react-native';
import { REPORTING_CURRENCY_OPTIONS } from '../utils/currency';
import { ACCENT_SWATCHES, type ThemeMode, type ThemePresetId } from '../context/ThemeContext';
import { useOnboarding } from '../context/OnboardingContext';
import type { FontPairId } from '../theme';
import { PRIVACY_POLICY_URL } from '../services/legal';
import { exportBackupJson, exportTransactionsCsv } from '../services/dataExport';
import { undoRestore } from '../services/backup';
import { hasSafetyCopy } from '../services/backup/files';
import { useReload } from '../context/ReloadContext';
import { LookPicker } from '../components/LookPicker';
import { RestoreSheet } from '../components/forms/RestoreSheet';
import { DataHandlingSheet } from '../components/forms/DataHandlingSheet';
import { CategoryManagerSheet } from '../components/forms/CategoryManagerSheet';
import { createLookStyles } from '../lookStyles';

export function SettingsScreen() {
  const {
    mode,
    setMode,
    presetId,
    setPreset,
    presets,
    accent,
    setAccent,
    fontPairId,
    setFontPair,
    fontPairs,
    look,
    navStyle,
    setNavStyle,
    colors,
  } = useTheme();
  const {
    clearAllData,
    reportingCurrency,
    setReportingCurrency,
    scheduledOccurrences,
    scheduledNotificationStatus,
    requestScheduledNotificationPermission,
    syncScheduledNotifications,
  } = useBudget();
  const { isAppLockEnabled, setAppLockEnabled } = useLock();
  const { replay: replayOnboarding } = useOnboarding();

  const styles = React.useMemo(() => createStyles(colors), [colors]);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderNote, setReminderNote] = useState('');
  const modern = look === 'modern';
  const [showTheme, setShowTheme] = useState(false);
  const [showDataHandling, setShowDataHandling] = useState(false);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [exportBusy, setExportBusy] = useState<null | 'json' | 'csv'>(null);
  const [exportNote, setExportNote] = useState('');
  const reload = useReload();
  const [showRestore, setShowRestore] = useState(false);
  const [canUndoRestore, setCanUndoRestore] = useState(false);

  useEffect(() => {
    hasSafetyCopy().then(setCanUndoRestore).catch(() => undefined);
  }, []);

  const confirmUndoRestore = () =>
    Alert.alert(
      'Undo the last restore?',
      'This brings back what was in the app before you restored the backup. Anything you added since then is lost.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Undo restore',
          style: 'destructive',
          onPress: () =>
            undoRestore()
              .then(reload)
              .catch(() => Alert.alert('Could not undo', 'Your data was not changed.')),
        },
      ],
    );

  const handleExport = async (kind: 'json' | 'csv') => {
    setExportBusy(kind);
    setExportNote('');
    try {
      const result =
        kind === 'json' ? await exportBackupJson() : await exportTransactionsCsv();
      const left = 'photosLeftOut' in result ? Number(result.photosLeftOut) : 0;
      const photoNote =
        left > 0 ? ` ${left} receipt ${left === 1 ? 'photo was' : 'photos were'} too large to include.` : '';
      setExportNote(
        result.shared
          ? `Created ${result.filename}. Keep it somewhere other than this phone.${photoNote}`
          : `Saved to ${result.uri}. Sharing isn't available on this device.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setExportNote(`Export failed: ${msg}`);
    } finally {
      setExportBusy(null);
    }
  };

  const openPrivacyPolicy = () => {
    Linking.openURL(PRIVACY_POLICY_URL).catch(() => undefined);
  };

  const reminderEnabled = scheduledNotificationStatus === 'granted';
  const reminderDenied = scheduledNotificationStatus === 'denied';
  const hasOccurrences = scheduledOccurrences.length > 0;

  const handleReminderToggle = async (next: boolean) => {
    setReminderNote('');
    if (next) {
      setReminderBusy(true);
      try {
        const status = await requestScheduledNotificationPermission();
        if (status !== 'granted') {
          setReminderNote('Reminders blocked. Enable notifications in your device settings.');
        } else if (!hasOccurrences) {
          setReminderNote('Reminders enabled. Add a recurring schedule to schedule reminders.');
        } else {
          setReminderNote('Reminders enabled.');
        }
      } finally {
        setReminderBusy(false);
      }
      return;
    }

    setReminderNote('Open device settings to disable schedule notifications.');
    Linking.openSettings().catch(() => undefined);
  };

  const handleReminderSync = async () => {
    setReminderBusy(true);
    setReminderNote('');
    try {
      const result = await syncScheduledNotifications();
      setReminderNote(
        `${result.scheduled} reminder${result.scheduled === 1 ? '' : 's'} scheduled.`,
      );
    } finally {
      setReminderBusy(false);
    }
  };

  const themeCard = (
    <>
      <View style={styles.card}>
        <View style={styles.themeBlock}>
          <View style={styles.rowLeft}>
            <Palette size={20} color={colors.stone500} />
            <Text style={styles.rowLabel}>Preset</Text>
          </View>
          <View style={styles.presetGrid}>
            {presets.map((p) => {
              const active = presetId === p.id;
              const swatchPalette = mode === 'dark' ? p.dark : p.light;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => setPreset(p.id as ThemePresetId)}
                  style={[
                    styles.presetCard,
                    active && { borderColor: colors.rust, backgroundColor: colors.cream },
                  ]}
                >
                  <View style={styles.presetSwatchRow}>
                    <View style={[styles.presetSwatch, { backgroundColor: swatchPalette.paper }]} />
                    <View style={[styles.presetSwatch, { backgroundColor: swatchPalette.ink }]} />
                    <View style={[styles.presetSwatch, { backgroundColor: accent ?? swatchPalette.rust }]} />
                  </View>
                  <View style={styles.presetCardHead}>
                    <Text style={styles.presetName}>{p.name}</Text>
                    {active ? <Check size={14} color={colors.rust} strokeWidth={3} /> : null}
                  </View>
                  <Text style={styles.presetDescription} numberOfLines={2}>
                    {p.description}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.themeBlock}>
          <View style={styles.rowLeft}>
            <Sparkles size={20} color={colors.stone500} />
            <Text style={styles.rowLabel}>Accent color</Text>
          </View>
          <View style={styles.swatchGrid}>
            <Pressable
              onPress={() => setAccent(null)}
              style={[
                styles.accentSwatchAuto,
                accent === null && { borderColor: colors.rust, borderWidth: 2 },
              ]}
            >
              <Text style={styles.accentSwatchAutoLabel}>Auto</Text>
            </Pressable>
            {ACCENT_SWATCHES.map((swatch) => {
              const active = accent === swatch;
              return (
                <Pressable
                  key={swatch}
                  onPress={() => setAccent(swatch)}
                  style={[
                    styles.accentSwatch,
                    { backgroundColor: swatch },
                    active && styles.accentSwatchActive,
                  ]}
                >
                  {active ? <Check size={12} color={colors.paper} strokeWidth={3} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.themeHint}>
            "Auto" uses the preset's default accent. Pick a color to override it everywhere.
          </Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.themeBlock}>
          <View style={styles.rowLeft}>
            <Type size={20} color={colors.stone500} />
            <Text style={styles.rowLabel}>Font</Text>
          </View>
          <View style={{ gap: 10 }}>
            {fontPairs.map((pair) => {
              const active = fontPairId === pair.id;
              return (
                <Pressable
                  key={pair.id}
                  onPress={() => setFontPair(pair.id as FontPairId)}
                  style={[
                    styles.fontRow,
                    active && { borderColor: colors.rust, backgroundColor: colors.cream },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[styles.fontPreviewDisplay, { fontFamily: pair.fonts.display }]}
                      numberOfLines={1}
                    >
                      {pair.name}
                    </Text>
                    <Text
                      style={[styles.fontPreviewBody, { fontFamily: pair.fonts.body }]}
                      numberOfLines={1}
                    >
                      {pair.description}
                    </Text>
                  </View>
                  {active ? <Check size={16} color={colors.rust} strokeWidth={3} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.themeHint}>
            Font changes apply right away. All bundled — no network required.
          </Text>
        </View>
      </View>
    </>
  );

  const categoriesSection = (
    <>
      <Text style={styles.sectionHeader}>{modern ? 'Categories' : 'Customization'}</Text>
      <View style={styles.card}>
        <Pressable
          onPress={() => setShowCategoryManager(true)}
          style={styles.aboutRow}
          accessibilityRole="button"
        >
          <View style={styles.rowLeft}>
            <Tag size={20} color={colors.stone500} />
            <View style={styles.rowCopy}>
              <Text style={styles.rowLabel}>Manage categories</Text>
              <Text style={styles.aboutMeta}>
                Add, rename, recolor, change icons, or delete custom categories
              </Text>
            </View>
          </View>
          <ChevronRight size={16} color={colors.stone500} />
        </Pressable>
      </View>
    </>
  );

  const dataSection = (
    <>
      <Text style={styles.sectionHeader}>{modern ? 'Backup and export' : 'Data'}</Text>
      <View style={styles.card}>
        <Pressable
          onPress={() => handleExport('json')}
          disabled={exportBusy !== null}
          style={[styles.aboutRow, exportBusy === 'json' && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel="Export full backup as JSON"
        >
          <View style={styles.rowLeft}>
            <Database size={20} color={colors.stone500} />
            <View style={styles.rowCopy}>
              <Text style={styles.rowLabel}>Export full backup (JSON)</Text>
              <Text style={styles.aboutMeta}>
                Includes receipt photos. Not encrypted.
              </Text>
            </View>
          </View>
          {exportBusy === 'json' ? (
            <ActivityIndicator color={colors.rust} />
          ) : (
            <ChevronRight size={16} color={colors.stone500} />
          )}
        </Pressable>

        <View style={styles.divider} />

        <Pressable
          onPress={() => handleExport('csv')}
          disabled={exportBusy !== null}
          style={[styles.aboutRow, exportBusy === 'csv' && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel="Export transactions as CSV"
        >
          <View style={styles.rowLeft}>
            <Download size={20} color={colors.stone500} />
            <View style={styles.rowCopy}>
              <Text style={styles.rowLabel}>Export transactions (CSV)</Text>
              <Text style={styles.aboutMeta}>
                Open in Excel, Numbers, or Google Sheets
              </Text>
            </View>
          </View>
          {exportBusy === 'csv' ? (
            <ActivityIndicator color={colors.rust} />
          ) : (
            <ChevronRight size={16} color={colors.stone500} />
          )}
        </Pressable>
        {exportNote ? <Text style={styles.exportNote}>{exportNote}</Text> : null}

        <View style={styles.divider} />

        <Pressable
          onPress={() => setShowRestore(true)}
          style={styles.aboutRow}
          accessibilityRole="button"
        >
          <View style={styles.rowLeft}>
            <ArchiveRestore size={20} color={colors.stone500} />
            <View style={styles.rowCopy}>
              <Text style={styles.rowLabel}>Restore a backup</Text>
              <Text style={styles.aboutMeta}>Bring your data back, or move to a new phone</Text>
            </View>
          </View>
          <ChevronRight size={16} color={colors.stone500} />
        </Pressable>

        {canUndoRestore ? (
          <>
            <View style={styles.divider} />
            <Pressable
              onPress={confirmUndoRestore}
              style={styles.aboutRow}
              accessibilityRole="button"
            >
              <View style={styles.rowLeft}>
                <Undo2 size={20} color={colors.stone500} />
                <View style={styles.rowCopy}>
                  <Text style={styles.rowLabel}>Undo last restore</Text>
                  <Text style={styles.aboutMeta}>Go back to what you had before</Text>
                </View>
              </View>
              <ChevronRight size={16} color={colors.stone500} />
            </Pressable>
          </>
        ) : null}
      </View>
    </>
  );

  return (
    <View style={styles.container}>
      {look === 'classic' ? <Text style={styles.headerTitle}>Settings</Text> : null}

      <View style={styles.card}>
        <View style={{ gap: 14, padding: 16, paddingBottom: 6 }}>
          <View style={styles.rowLeft}>
            <LayoutTemplate size={20} color={colors.stone500} />
            <Text style={styles.rowLabel}>Look</Text>
          </View>
          <LookPicker />
        </View>

        <View style={styles.appearanceRow}>
          <View style={styles.rowLeft}>
            <SunMoon size={20} color={colors.stone500} />
            <Text style={styles.rowLabel}>Appearance</Text>
          </View>
          <View style={styles.modeToggle}>
            {([
              { id: 'light', label: 'Light', Icon: Sun },
              { id: 'dark', label: 'Dark', Icon: Moon },
              { id: 'system', label: 'Auto', Icon: SunMoon },
            ] as { id: ThemeMode; label: string; Icon: typeof Sun }[]).map(({ id, label, Icon }) => {
              const active = mode === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => setMode(id)}
                  style={[
                    styles.modeBtn,
                    active && { backgroundColor: colors.rust },
                  ]}
                >
                  <Icon size={14} color={active ? colors.paper : colors.stone500} />
                  <Text
                    style={[
                      styles.modeBtnLabel,
                      { color: active ? colors.paper : colors.inkSoft },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.row}>
          <View style={styles.rowLeft}>
            <PanelBottom size={20} color={colors.stone500} />
            <Text style={styles.rowLabel}>Bottom navigation bar</Text>
          </View>
          <Switch
            accessibilityLabel="Bottom navigation bar"
            value={navStyle === 'bottom'}
            onValueChange={(on) => setNavStyle(on ? 'bottom' : 'top')}
            trackColor={{ true: colors.rust, false: colors.chip }}
            thumbColor={colors.cream}
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.row}>
          <View style={styles.rowLeft}>
            <Lock size={20} color={colors.stone500} />
            <Text style={styles.rowLabel}>App lock</Text>
          </View>
          <Switch
            value={isAppLockEnabled}
            onValueChange={async (val) => { await setAppLockEnabled(val); }}
            trackColor={{ true: colors.rust, false: colors.chip }}
            thumbColor={colors.cream}
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.reminderBlock}>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Bell size={20} color={colors.stone500} />
              <View style={styles.rowCopy}>
                <Text style={styles.rowLabel}>Schedule reminders</Text>
                <Text style={styles.reminderMeta}>
                  {reminderEnabled
                    ? `${scheduledOccurrences.length} occurrence${scheduledOccurrences.length === 1 ? '' : 's'} watched`
                    : reminderDenied
                    ? 'Blocked in device settings'
                    : 'Local reminders for recurring income and expenses'}
                </Text>
              </View>
            </View>
            {reminderBusy ? (
              <ActivityIndicator color={colors.rust} />
            ) : (
              <Switch
                value={reminderEnabled}
                onValueChange={handleReminderToggle}
                trackColor={{ true: colors.rust, false: colors.chip }}
                thumbColor={colors.cream}
              />
            )}
          </View>
          {reminderEnabled ? (
            <Pressable
              onPress={handleReminderSync}
              disabled={reminderBusy || !hasOccurrences}
              style={[
                styles.reminderSyncBtn,
                (reminderBusy || !hasOccurrences) && { opacity: 0.4 },
              ]}
            >
              <Text style={styles.reminderSyncLabel}>Sync now</Text>
            </Pressable>
          ) : reminderDenied ? (
            <Pressable
              onPress={() => Linking.openSettings().catch(() => undefined)}
              style={styles.reminderSyncBtn}
            >
              <Text style={styles.reminderSyncLabel}>Open device settings</Text>
            </Pressable>
          ) : null}
          {reminderNote ? <Text style={styles.reminderNote}>{reminderNote}</Text> : null}
        </View>

        <View style={styles.divider} />

        <View style={styles.currencyRow}>
          <View style={styles.rowLeft}>
            <DollarSign size={20} color={colors.stone500} />
            <Text style={styles.rowLabel}>Reporting Currency</Text>
          </View>
          <View style={styles.currencyToggle}>
            {REPORTING_CURRENCY_OPTIONS.map((option) => (
              <Pressable
                key={option.code}
                onPress={() => setReportingCurrency(option)}
                style={[
                  styles.currencyBtn,
                  reportingCurrency.code === option.code && { backgroundColor: colors.rust },
                ]}
              >
                <Text
                  style={[
                    styles.currencyBtnText,
                    reportingCurrency.code === option.code && { color: colors.paper },
                  ]}
                >
                  {option.code}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>

      {modern ? (
        <>
          {dataSection}
          {categoriesSection}
          <Text style={styles.sectionHeader}>Colours and fonts</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showTheme }}
            onPress={() => setShowTheme(!showTheme)}
            style={[styles.card, styles.fold]}
          >
            <Palette size={20} color={colors.stone500} />
            <Text style={[styles.rowLabel, { flex: 1 }]}>
              {presets.find((p) => p.id === presetId)?.name}, {fontPairs.find((f) => f.id === fontPairId)?.name}
            </Text>
            {showTheme ? <ChevronUp size={18} color={colors.stone500} /> : <ChevronDown size={18} color={colors.stone500} />}
          </Pressable>
          {showTheme ? themeCard : null}
        </>
      ) : (
        <>
          <Text style={styles.sectionHeader}>Theme</Text>
          {themeCard}
          {categoriesSection}
          {dataSection}
        </>
      )}

      <Text style={styles.sectionHeader}>About</Text>
      <View style={styles.card}>
        <Pressable
          onPress={() => setShowDataHandling(true)}
          style={styles.aboutRow}
          accessibilityRole="button"
        >
          <View style={styles.rowLeft}>
            <ShieldCheck size={20} color={colors.stone500} />
            <View style={styles.rowCopy}>
              <Text style={styles.rowLabel}>How data is handled</Text>
              <Text style={styles.aboutMeta}>
                What stays on this device and what doesn't
              </Text>
            </View>
          </View>
          <ChevronRight size={16} color={colors.stone500} />
        </Pressable>

        <View style={styles.divider} />

        <Pressable
          onPress={openPrivacyPolicy}
          style={styles.aboutRow}
          accessibilityRole="link"
        >
          <View style={styles.rowLeft}>
            <FileText size={20} color={colors.stone500} />
            <View style={styles.rowCopy}>
              <Text style={styles.rowLabel}>Privacy policy</Text>
              <Text style={styles.aboutMeta}>Opens in your browser</Text>
            </View>
          </View>
          <ExternalLink size={16} color={colors.stone500} />
        </Pressable>

        <View style={styles.divider} />

        <Pressable
          onPress={replayOnboarding}
          style={styles.aboutRow}
          accessibilityRole="button"
        >
          <View style={styles.rowLeft}>
            <Info size={20} color={colors.stone500} />
            <View style={styles.rowCopy}>
              <Text style={styles.rowLabel}>Show intro again</Text>
              <Text style={styles.aboutMeta}>Replay the welcome screens</Text>
            </View>
          </View>
          <ChevronRight size={16} color={colors.stone500} />
        </Pressable>
      </View>

      <Text style={styles.sectionHeader}>Danger Zone</Text>
      <View style={styles.card}>
        <Pressable
          onPress={() =>
            Alert.alert(
              'Delete everything?',
              'This permanently deletes all your entries, accounts, budgets and photos from this phone. Export a backup first if you may want them again.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete everything', style: 'destructive', onPress: () => clearAllData() },
              ],
            )
          }
          style={styles.dangerRow}
        >
          <Trash2 size={20} color={colors.clay} />
          <Text style={styles.dangerLabel}>Clear All Data & Reset</Text>
        </Pressable>
        <Text style={styles.dangerDesc}>
          This permanently deletes everything in the app from this phone.
        </Text>
      </View>

      <DataHandlingSheet
        visible={showDataHandling}
        onClose={() => setShowDataHandling(false)}
      />

      <RestoreSheet visible={showRestore} onClose={() => setShowRestore(false)} />

      <CategoryManagerSheet
        visible={showCategoryManager}
        onClose={() => setShowCategoryManager(false)}
      />
    </View>
  );
}

const createStyles = (colors: any) =>
  createLookStyles(colors, {
    fold: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 16 },
    headerTitle: { fontFamily: fonts.displayLight, fontSize: 32, color: colors.ink, marginBottom: 8 },
    container: { gap: 24 },
    card: {
      backgroundColor: colors.cream,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 16,
    },
    currencyRow: {
      padding: 16,
      gap: 12,
    },
    rowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      flexShrink: 1,
    },
    rowCopy: { flexShrink: 1 },
    rowLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 15,
      color: colors.ink,
    },
    divider: {
      height: 1,
      backgroundColor: colors.borderSoft,
      marginHorizontal: 16,
    },
    reminderBlock: {
      paddingBottom: 12,
    },
    reminderMeta: {
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.stone500,
      marginTop: 2,
    },
    reminderSyncBtn: {
      alignSelf: 'flex-start',
      marginLeft: 48,
      marginRight: 16,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.chip,
    },
    reminderSyncLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      color: colors.rust,
    },
    reminderNote: {
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.stone500,
      paddingHorizontal: 16,
      marginTop: 6,
    },
    appearanceRow: {
      padding: 16,
      gap: 12,
    },
    modeToggle: {
      flexDirection: 'row',
      backgroundColor: colors.chip,
      borderRadius: 999,
      padding: 4,
      gap: 4,
    },
    modeBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 8,
      borderRadius: 999,
    },
    modeBtnLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      letterSpacing: 0.3,
    },
    themeBlock: {
      padding: 16,
      gap: 12,
    },
    presetGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    presetCard: {
      width: '48%',
      flexGrow: 1,
      padding: 12,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      backgroundColor: colors.paper,
      gap: 8,
    },
    presetSwatchRow: {
      flexDirection: 'row',
      gap: 4,
      height: 18,
      borderRadius: 4,
      overflow: 'hidden',
    },
    presetSwatch: {
      flex: 1,
      borderRadius: 4,
    },
    presetCardHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    presetName: {
      fontFamily: fonts.displayMedium,
      fontSize: 14,
      color: colors.ink,
    },
    presetDescription: {
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.stone500,
      lineHeight: 15,
    },
    swatchGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      alignItems: 'center',
    },
    accentSwatch: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accentSwatchActive: {
      borderWidth: 2,
      borderColor: colors.ink,
    },
    accentSwatchAuto: {
      paddingHorizontal: 12,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.chip,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
    accentSwatchAutoLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 11,
      color: colors.inkSoft,
    },
    themeHint: {
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.stone500,
      lineHeight: 15,
    },
    fontRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      backgroundColor: colors.paper,
    },
    fontPreviewDisplay: {
      fontSize: 18,
      color: colors.ink,
    },
    fontPreviewBody: {
      fontSize: 12,
      color: colors.stone500,
      marginTop: 2,
    },
    currencyToggle: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      backgroundColor: colors.chip,
      padding: 6,
      borderRadius: 12,
      alignSelf: 'stretch',
    },
    currencyBtn: {
      flexGrow: 1,
      flexBasis: '30%',
      alignItems: 'center',
      paddingHorizontal: 10,
      paddingVertical: 10,
      borderRadius: 8,
    },
    currencyBtnText: {
      fontFamily: fonts.bodyMedium,
      fontSize: 14,
      color: colors.inkSoft,
    },
    sectionHeader: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: colors.stone500,
      marginTop: 8,
    },
    aboutRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
      paddingHorizontal: 16,
      gap: 12,
    },
    aboutMeta: {
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.stone500,
      marginTop: 2,
    },
    exportNote: {
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.stone500,
      paddingHorizontal: 16,
      paddingBottom: 14,
      paddingTop: 4,
      lineHeight: 16,
    },
    dangerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 16,
    },
    dangerLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 15,
      color: colors.clay,
    },
    dangerDesc: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.stone500,
      paddingHorizontal: 16,
      paddingBottom: 16,
      marginTop: -8,
      lineHeight: 18,
    },
  });
