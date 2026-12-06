import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme/ThemeContext';

interface PinKeypadProps {
  pin: string;
  pinLength: number;
  onChangePin: (next: string) => void;
  onSubmitPin?: (completedPin: string) => void;
  disabled?: boolean;
  errorMessage?: string | null;
  shakeTrigger?: number;
  showBiometricButton?: boolean;
  biometricLabel?: string;
  onBiometricPress?: () => void;
}

const KEYPAD_ROWS: readonly (readonly string[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['BIO', '0', 'DEL'],
];

export default function PinKeypad({
  pin,
  pinLength,
  onChangePin,
  onSubmitPin,
  disabled = false,
  errorMessage,
  shakeTrigger = 0,
  showBiometricButton = false,
  biometricLabel = 'Fingerprint',
  onBiometricPress,
}: PinKeypadProps) {
  const { colors } = useTheme();
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const submitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (submitTimerRef.current) {
        clearTimeout(submitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (shakeTrigger <= 0) return;
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 45, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 45, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 45, useNativeDriver: true }),
    ]).start();
  }, [shakeTrigger, shakeAnim]);

  const handleDigit = (digit: string) => {
    if (disabled || pin.length >= pinLength) return;
    const next = pin + digit;
    onChangePin(next);
    if (next.length === pinLength && onSubmitPin) {
      if (submitTimerRef.current) {
        clearTimeout(submitTimerRef.current);
      }
      // Briefly show the final dot fill before submitting
      submitTimerRef.current = setTimeout(() => {
        onSubmitPin(next);
      }, 75);
    }
  };

  const handleBackspace = () => {
    if (disabled || pin.length === 0) return;
    onChangePin(pin.slice(0, -1));
  };

  const bioIconName =
    biometricLabel === 'Face ID' ? 'scan-outline' : 'finger-print-outline';

  return (
    <View style={styles.container}>
      <Animated.View
        style={[styles.dotsRow, { transform: [{ translateX: shakeAnim }] }]}
        accessibilityLabel={`${pin.length} of ${pinLength} digits entered`}
      >
        {Array.from({ length: pinLength }).map((_, index) => {
          const filled = index < pin.length;
          return (
            <View
              key={index}
              style={[
                styles.dot,
                {
                  borderColor: errorMessage
                    ? colors.danger
                    : filled
                      ? colors.primary
                      : colors.border,
                  backgroundColor: filled ? colors.primary : 'transparent',
                },
              ]}
            />
          );
        })}
      </Animated.View>

      <View style={styles.errorSlot}>
        {errorMessage ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>
            {errorMessage}
          </Text>
        ) : null}
      </View>

      <View style={styles.keypad}>
        {KEYPAD_ROWS.map((row, rowIdx) => (
          <View key={rowIdx} style={styles.row}>
            {row.map((key) => {
              if (key === 'BIO') {
                if (!showBiometricButton || !onBiometricPress) {
                  return <View key="BIO_EMPTY" style={styles.keySpacer} />;
                }
                return (
                  <TouchableOpacity
                    key="BIO"
                    style={[
                      styles.actionKey,
                      { backgroundColor: colors.primary + '1A' },
                    ]}
                    onPress={onBiometricPress}
                    disabled={disabled}
                    activeOpacity={0.65}
                    accessibilityRole="button"
                    accessibilityLabel={`Unlock with ${biometricLabel}`}
                  >
                    <Ionicons
                      name={bioIconName}
                      size={26}
                      color={colors.primary}
                    />
                  </TouchableOpacity>
                );
              }

              if (key === 'DEL') {
                const canDelete = !disabled && pin.length > 0;
                return (
                  <TouchableOpacity
                    key="DEL"
                    style={styles.actionKey}
                    onPress={handleBackspace}
                    disabled={!canDelete}
                    activeOpacity={0.6}
                    accessibilityRole="button"
                    accessibilityLabel="Delete digit"
                  >
                    <Ionicons
                      name="backspace-outline"
                      size={24}
                      color={canDelete ? colors.textPrimary : colors.textSecondary}
                      style={{ opacity: canDelete ? 1 : 0.4 }}
                    />
                  </TouchableOpacity>
                );
              }

              return (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.digitKey,
                    {
                      backgroundColor: colors.inputFill,
                      borderColor: colors.border,
                      opacity: disabled ? 0.5 : 1,
                    },
                  ]}
                  onPress={() => handleDigit(key)}
                  disabled={disabled}
                  activeOpacity={0.6}
                  accessibilityRole="button"
                  accessibilityLabel={`Digit ${key}`}
                >
                  <Text style={[styles.digitText, { color: colors.textPrimary }]}>
                    {key}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    width: '100%',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 12,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  errorSlot: {
    minHeight: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  keypad: {
    gap: 14,
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digitKey: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digitText: {
    fontSize: 26,
    fontWeight: '600',
  },
  actionKey: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keySpacer: {
    width: 72,
    height: 72,
  },
});
