import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { bhkColors } from '../theme/tokens';

export function LaunchNoticeModal({
  ready = true,
  visible,
  onDismiss,
}: {
  ready?: boolean;
  visible: boolean;
  onDismiss: () => void;
}) {
  const [delayElapsed, setDelayElapsed] = useState(false);

  useEffect(() => {
    if (!ready || !visible) {
      setDelayElapsed(false);
      return;
    }
    const timer = setTimeout(() => setDelayElapsed(true), 1900);
    return () => clearTimeout(timer);
  }, [ready, visible]);

  return (
    <Modal
      visible={ready && visible && delayElapsed}
      animationType="fade"
      transparent
      onRequestClose={onDismiss}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.topRow}>
            <Image
              source={require('../../assets/logo-horizontal.png')}
              style={styles.logo}
              resizeMode="contain"
            />
            <Pressable
              style={styles.closeBtn}
              onPress={onDismiss}
              accessibilityLabel="Close launch notification"
            >
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.badgePill}>
            <Text style={styles.badgeText}>PREVIEW NOTICE</Text>
          </View>

          <Text style={styles.title}>Launching soon with original listings</Text>
          <Text style={styles.body}>
            Currently previewing sample flats &amp; PGs while we onboard verified Navi Mumbai
            owners.
          </Text>

          <Pressable style={styles.primaryBtn} onPress={onDismiss}>
            <Text style={styles.primaryBtnText}>Got it, explore preview</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'center',
    padding: 18,
  },
  sheet: {
    backgroundColor: bhkColors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 20,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logo: { width: 126, height: 24 },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: bhkColors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  badgePill: {
    alignSelf: 'flex-start',
    backgroundColor: bhkColors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: bhkColors.primary,
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: bhkColors.textPrimary,
  },
  body: {
    fontSize: 13,
    lineHeight: 20,
    color: bhkColors.textSecondary,
    marginBottom: 4,
  },
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: bhkColors.onPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
});
