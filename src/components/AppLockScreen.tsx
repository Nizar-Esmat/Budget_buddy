import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme/ThemeContext';
import { useAppLock } from '@/contexts/AppLockContext';
import { usePinCooldown } from '@/utils/usePinCooldown';
import PinKeypad from './PinKeypad';

export default function AppLockScreen() {
  const { colors } = useTheme();
  const {
    config,
    isLocked,
    biometricStatus,
    unlockWithPin,
    unlockWithBiometrics,
  } = useAppLock();

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const autoPromptedRef = useRef(false);

  const { isCoolingDown, remainingSeconds, applyLockout } =
    usePinCooldown(isLocked);

  const canUseBiometrics =
    config.biometricEnabled &&
    biometricStatus.isModuleAvailable &&
    biometricStatus.hasHardware &&
    biometricStatus.isEnrolled;

  const handleBiometricUnlock = useCallback(async () => {
    if (!canUseBiometrics || verifying) return;
    setVerifying(true);
    setError(null);
    try {
      await unlockWithBiometrics();
    } finally {
      setVerifying(false);
    }
  }, [canUseBiometrics, unlockWithBiometrics, verifying]);

  useEffect(() => {
    if (!isLocked) {
      autoPromptedRef.current = false;
      setPin('');
      setError(null);
      return;
    }
    if (canUseBiometrics && !isCoolingDown && !autoPromptedRef.current) {
      autoPromptedRef.current = true;
      handleBiometricUnlock().catch(() => {});
    }
  }, [isLocked, canUseBiometrics, isCoolingDown, handleBiometricUnlock]);

  const handleSubmitPin = async (candidate: string) => {
    if (verifying || isCoolingDown) return;
    setVerifying(true);
    try {
      const result = await unlockWithPin(candidate);
      if (result.ok) {
        setPin('');
        setError(null);
        return;
      }

      setPin('');
      setShakeTrigger((n) => n + 1);

      if (result.lockedUntilMs) {
        applyLockout(result.lockedUntilMs);
        setError(null);
      } else if (typeof result.remainingAttempts === 'number') {
        setError(
          `Incorrect PIN. ${result.remainingAttempts} ${
            result.remainingAttempts === 1 ? 'attempt' : 'attempts'
          } remaining.`,
        );
      } else {
        setError('Incorrect PIN. Please try again.');
      }
    } finally {
      setVerifying(false);
    }
  };

  if (!isLocked) {
    return null;
  }

  const displayedError = isCoolingDown
    ? `Too many attempts. Try again in ${remainingSeconds}s.`
    : error;

  return (
    <View
      style={[styles.overlay, { backgroundColor: colors.background }]}
      accessibilityViewIsModal
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.headerBlock}>
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: colors.primary + '22' },
            ]}
          >
            <Ionicons name="lock-closed" size={30} color={colors.primary} />
          </View>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            BudgetBuddy is Locked
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {canUseBiometrics
              ? `Enter your ${config.pinLength}-digit PIN or use ${biometricStatus.label}`
              : `Enter your ${config.pinLength}-digit PIN to unlock`}
          </Text>
        </View>

        <PinKeypad
          pin={pin}
          pinLength={config.pinLength}
          onChangePin={(next) => {
            if (error) setError(null);
            setPin(next);
          }}
          onSubmitPin={handleSubmitPin}
          disabled={verifying || isCoolingDown}
          errorMessage={displayedError}
          shakeTrigger={shakeTrigger}
          showBiometricButton={canUseBiometrics}
          biometricLabel={biometricStatus.label}
          onBiometricPress={handleBiometricUnlock}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 9999,
  },
  safeArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  headerBlock: {
    alignItems: 'center',
    marginBottom: 32,
  },
  iconBadge: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
});
