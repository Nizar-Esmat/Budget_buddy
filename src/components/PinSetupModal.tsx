import React, { useEffect, useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme/ThemeContext';
import { useAppLock } from '@/contexts/AppLockContext';
import { usePinCooldown } from '@/utils/usePinCooldown';
import { authenticateWithBiometrics, verifyAppPin } from '@/services/appLock';
import { PinLength } from '@/types';
import PinKeypad from './PinKeypad';

export type PinSetupMode = 'create' | 'verify_disable' | 'change';
type SetupStep = 'verify_current' | 'enter_new' | 'confirm_new';

interface PinSetupModalProps {
  visible: boolean;
  mode: PinSetupMode;
  onClose: () => void;
  onSuccess: () => void;
}

export default function PinSetupModal({
  visible,
  mode,
  onClose,
  onSuccess,
}: PinSetupModalProps) {
  const { colors } = useTheme();
  const { config, biometricStatus, enablePin, disableLock } = useAppLock();

  const [step, setStep] = useState<SetupStep>('enter_new');
  const [pinLength, setPinLength] = useState<PinLength>(4);
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const { isCoolingDown, remainingSeconds, applyLockout } = usePinCooldown(
    visible && step === 'verify_current',
  );

  useEffect(() => {
    if (!visible) return;
    setPin('');
    setFirstPin('');
    setError(null);
    setSubmitting(false);
    setPinLength(config.pinLength || 4);
    setStep(mode === 'create' ? 'enter_new' : 'verify_current');
  }, [visible, mode, config.pinLength]);

  const canVerifyWithBiometrics =
    step === 'verify_current' &&
    config.biometricEnabled &&
    biometricStatus.isModuleAvailable &&
    biometricStatus.hasHardware &&
    biometricStatus.isEnrolled;

  const completeCurrentVerification = async () => {
    if (mode === 'verify_disable') {
      await disableLock();
      onSuccess();
    } else {
      setPin('');
      setError(null);
      setStep('enter_new');
    }
  };

  const handleBiometricVerify = async () => {
    if (!canVerifyWithBiometrics || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const prompt =
        mode === 'verify_disable'
          ? 'Verify identity to disable PIN lock'
          : 'Verify identity to change PIN';
      const res = await authenticateWithBiometrics(prompt);
      if (res.success) {
        await completeCurrentVerification();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitPin = async (entered: string) => {
    if (submitting) return;

    if (step === 'verify_current') {
      if (isCoolingDown) return;
      setSubmitting(true);
      try {
        const res = await verifyAppPin(entered);
        if (res.ok) {
          await completeCurrentVerification();
          return;
        }
        setPin('');
        setShakeTrigger((n) => n + 1);
        if (res.lockedUntilMs) {
          applyLockout(res.lockedUntilMs);
          setError(null);
        } else if (typeof res.remainingAttempts === 'number') {
          setError(
            `Incorrect PIN. ${res.remainingAttempts} ${
              res.remainingAttempts === 1 ? 'attempt' : 'attempts'
            } remaining.`,
          );
        } else {
          setError('Incorrect PIN.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (step === 'enter_new') {
      setFirstPin(entered);
      setPin('');
      setError(null);
      setStep('confirm_new');
      return;
    }

    // confirm_new
    if (entered !== firstPin) {
      setPin('');
      setShakeTrigger((n) => n + 1);
      setError('PINs do not match. Please try again.');
      return;
    }

    setSubmitting(true);
    try {
      await enablePin(entered, pinLength);
      onSuccess();
    } catch (e) {
      setPin('');
      setError(e instanceof Error ? e.message : 'Failed to save PIN.');
    } finally {
      setSubmitting(false);
    }
  };

  const activePinLength =
    step === 'verify_current' ? config.pinLength : pinLength;

  const heading =
    step === 'verify_current'
      ? mode === 'verify_disable'
        ? 'Disable PIN Lock'
        : 'Verify Current PIN'
      : step === 'enter_new'
        ? mode === 'change'
          ? 'Enter New PIN'
          : 'Create a PIN'
        : 'Confirm Your PIN';

  const subheading =
    step === 'verify_current'
      ? `Enter your current ${config.pinLength}-digit PIN to continue`
      : step === 'enter_new'
        ? `Choose a ${pinLength}-digit numeric PIN to lock BudgetBuddy`
        : 'Re-enter your PIN to confirm';

  const displayedError =
    step === 'verify_current' && isCoolingDown
      ? `Too many attempts. Try again in ${remainingSeconds}s.`
      : error;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={() => {
        if (!submitting) onClose();
      }}
    >
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => {
              if (!submitting) onClose();
            }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
          >
            <Ionicons name="close" size={24} color={colors.textPrimary} />
          </TouchableOpacity>

          {step === 'confirm_new' ? (
            <TouchableOpacity
              onPress={() => {
                setStep('enter_new');
                setPin('');
                setFirstPin('');
                setError(null);
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Start over"
            >
              <Text style={[styles.resetLink, { color: colors.primary }]}>
                Start Over
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 24 }} />
          )}
        </View>

        <View style={styles.body}>
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: colors.primary + '22' },
            ]}
          >
            <Ionicons
              name={step === 'verify_current' ? 'shield-checkmark-outline' : 'keypad-outline'}
              size={28}
              color={colors.primary}
            />
          </View>

          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {heading}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {subheading}
          </Text>

          {step === 'enter_new' && (
            <View
              style={[
                styles.lengthSelector,
                {
                  backgroundColor: colors.inputFill,
                  borderColor: colors.border,
                },
              ]}
            >
              {([4, 6] as PinLength[]).map((len) => {
                const selected = pinLength === len;
                return (
                  <TouchableOpacity
                    key={len}
                    style={[
                      styles.lengthOption,
                      selected && {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        borderWidth: 1,
                      },
                    ]}
                    onPress={() => {
                      if (pinLength !== len) {
                        setPinLength(len);
                        setPin('');
                        setError(null);
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.lengthOptionText,
                        {
                          color: selected
                            ? colors.textPrimary
                            : colors.textSecondary,
                          fontWeight: selected ? '700' : '500',
                        },
                      ]}
                    >
                      {`${len} Digits`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <PinKeypad
            pin={pin}
            pinLength={activePinLength}
            onChangePin={(next) => {
              if (error) setError(null);
              setPin(next);
            }}
            onSubmitPin={handleSubmitPin}
            disabled={submitting || (step === 'verify_current' && isCoolingDown)}
            errorMessage={displayedError}
            shakeTrigger={shakeTrigger}
            showBiometricButton={canVerifyWithBiometrics}
            biometricLabel={biometricStatus.label}
            onBiometricPress={handleBiometricVerify}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  resetLink: {
    fontSize: 14,
    fontWeight: '600',
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  iconBadge: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginBottom: 6,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
  },
  lengthSelector: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
    marginBottom: 24,
    width: 210,
  },
  lengthOption: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  lengthOptionText: {
    fontSize: 13,
  },
});
