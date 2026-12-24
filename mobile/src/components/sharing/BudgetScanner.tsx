import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLock } from '../../context/LockContext';
import { useTheme } from '../../context/ThemeContext';
import { FrameCollector, ShareCodeError } from '../../services/sharedBudgets/codec';
import { fonts } from '../../theme';
import type { SharedBudgetCore } from '../../types';

export function BudgetScanner({ onScanned }: { onScanned: (shared: SharedBudgetCore) => void }) {
  const { colors } = useTheme();
  const { withoutLocking } = useLock();
  const [permission, requestPermission] = useCameraPermissions();
  const [progress, setProgress] = useState<{ have: number; total: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const collector = useRef(new FrameCollector());
  const finished = useRef(false);
  const asked = useRef(false);

  const ask = () => withoutLocking(requestPermission).catch(() => undefined);

  useEffect(() => {
    if (!permission || permission.granted || !permission.canAskAgain || asked.current) return;
    asked.current = true;
    ask();
  }, [permission]);

  const handleCode = (data: string) => {
    if (finished.current) return;
    try {
      const step = collector.current.add(data);
      if (step.kind === 'done') {
        // The camera can report the same code again before we unmount.
        finished.current = true;
        onScanned(step.shared);
      } else if (step.kind === 'progress') {
        setMessage(null);
        setProgress((old) =>
          old?.have === step.have && old.total === step.total
            ? old
            : { have: step.have, total: step.total },
        );
      } else {
        setMessage('That is not a budget code from this app.');
      }
    } catch (error) {
      collector.current.reset();
      setProgress(null);
      setMessage(
        error instanceof ShareCodeError ? error.message : 'That code could not be read. Try again.',
      );
    }
  };

  if (!permission) return <ActivityIndicator color={colors.rust} />;

  if (!permission.granted) {
    return (
      <View style={[styles.denied, { backgroundColor: colors.paper, borderColor: colors.borderSoft }]}>
        <Text style={[styles.text, { color: colors.ink }]}>
          Scanning needs the camera. The picture is only used to read the code and is never saved.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => (permission.canAskAgain ? ask() : Linking.openSettings())}
          style={[styles.button, { backgroundColor: colors.ink }]}
        >
          <Text style={[styles.buttonLabel, { color: colors.paper }]}>
            {permission.canAskAgain ? 'Allow camera' : 'Open phone settings'}
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.camera}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => handleCode(data)}
        />
      </View>
      <Text
        style={[styles.text, { color: message ? colors.clay : colors.stone500, textAlign: 'center' }]}
        accessibilityLiveRegion="polite"
      >
        {message ??
          (progress
            ? `Read ${progress.have} of ${progress.total} codes. Keep holding.`
            : 'Point the camera at the code on the other phone.')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  camera: { height: 300, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000000' },
  text: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  denied: { padding: 16, gap: 14, borderRadius: 16, borderWidth: 1 },
  button: { paddingVertical: 12, borderRadius: 999, alignItems: 'center' },
  buttonLabel: { fontFamily: fonts.bodyMedium, fontSize: 13 },
});
