import { Platform } from 'react-native';
import type * as ExpoLocalAuthentication from 'expo-local-authentication';
import type * as ExpoSecureStore from 'expo-secure-store';
import type * as ExpoCrypto from 'expo-crypto';
import { AppLockConfig, BiometricStatus, PinLength } from '@/types';
import {
  deleteRegistryMetaValue,
  getRegistryMetaValue,
  setRegistryMetaValue,
} from '@/services/database/users';
import { sha256Hex } from '@/utils/sha256';

const CONFIG_KEY = 'budgetbuddy_app_lock_config';
const PIN_HASH_KEY = 'budgetbuddy_app_lock_pin_hash';
const FAILURES_KEY = 'budgetbuddy_app_lock_failures';

export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30_000;

export const DEFAULT_APP_LOCK_CONFIG: AppLockConfig = {
  pinEnabled: false,
  biometricEnabled: false,
  pinLength: 4,
};

interface FailureState {
  count: number;
  lockedUntilMs: number | null;
}

export interface PinVerificationResult {
  ok: boolean;
  remainingAttempts?: number;
  lockedUntilMs?: number;
}

let LocalAuth: typeof ExpoLocalAuthentication | null = null;
let SecureStore: typeof ExpoSecureStore | null = null;
let Crypto: typeof ExpoCrypto | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  LocalAuth = require('expo-local-authentication');
} catch {
  LocalAuth = null;
}

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SecureStore = require('expo-secure-store');
} catch {
  SecureStore = null;
}

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Crypto = require('expo-crypto');
} catch {
  Crypto = null;
}

let _secureStoreReady: boolean | null = null;

async function isSecureStoreReady(): Promise<boolean> {
  if (_secureStoreReady !== null) {
    return _secureStoreReady;
  }
  if (
    Platform.OS === 'web' ||
    !SecureStore ||
    typeof SecureStore.isAvailableAsync !== 'function' ||
    typeof SecureStore.getItemAsync !== 'function'
  ) {
    _secureStoreReady = false;
    return false;
  }
  try {
    _secureStoreReady = await SecureStore.isAvailableAsync();
  } catch {
    _secureStoreReady = false;
  }
  return _secureStoreReady;
}

async function readLockItem(key: string): Promise<string | null> {
  if (await isSecureStoreReady() && SecureStore) {
    try {
      const value = await SecureStore.getItemAsync(key);
      if (value !== null) {
        return value;
      }
      // Migrate any legacy fallback entry created before the native binary was rebuilt
      const fallback = await getRegistryMetaValue(key);
      if (fallback !== null) {
        await SecureStore.setItemAsync(key, fallback);
        await deleteRegistryMetaValue(key).catch(() => {});
        return fallback;
      }
      return null;
    } catch {
      _secureStoreReady = false;
    }
  }
  return getRegistryMetaValue(key);
}

async function writeLockItem(key: string, value: string): Promise<void> {
  if (await isSecureStoreReady() && SecureStore) {
    try {
      await SecureStore.setItemAsync(key, value);
      await deleteRegistryMetaValue(key).catch(() => {});
      return;
    } catch {
      _secureStoreReady = false;
    }
  }
  await setRegistryMetaValue(key, value);
}

async function deleteLockItem(key: string): Promise<void> {
  if (await isSecureStoreReady() && SecureStore) {
    await SecureStore.deleteItemAsync(key).catch(() => {});
  }
  await deleteRegistryMetaValue(key).catch(() => {});
}

/**
 * PIN Lock is supported on all native targets (uses SecureStore when compiled in,
 * with local registry DB fallback on older dev-client binaries).
 */
export function isAppLockSupported(): boolean {
  return Platform.OS !== 'web';
}

/**
 * Checks whether the native LocalAuthentication module is linked in this build.
 */
export function isBiometricModuleSupported(): boolean {
  return (
    Platform.OS !== 'web' &&
    LocalAuth !== null &&
    typeof LocalAuth.authenticateAsync === 'function'
  );
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function generateSaltHex(): Promise<string> {
  if (Crypto && typeof Crypto.getRandomBytesAsync === 'function') {
    try {
      const bytes = await Crypto.getRandomBytesAsync(16);
      return bytesToHex(bytes);
    } catch {
      // Fall through if native module is missing in an older dev client
    }
  }

  const webCrypto = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto;
  if (webCrypto && typeof webCrypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    webCrypto.getRandomValues(bytes);
    return bytesToHex(bytes);
  }

  const fallback = new Uint8Array(16);
  for (let i = 0; i < fallback.length; i++) {
    fallback[i] = Math.floor(Math.random() * 256);
  }
  return bytesToHex(fallback);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hashPin(pin: string, salt: string): Promise<string> {
  const payload = `${salt}:${pin}`;
  if (Crypto && typeof Crypto.digestStringAsync === 'function') {
    try {
      return await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        payload,
      );
    } catch {
      // Fall back to JS SHA-256 when expo-crypto native module is missing
    }
  }
  return sha256Hex(payload);
}

async function saveConfig(config: AppLockConfig): Promise<void> {
  await writeLockItem(CONFIG_KEY, JSON.stringify(config));
}

async function readFailureState(): Promise<FailureState> {
  try {
    const raw = await readLockItem(FAILURES_KEY);
    if (!raw) return { count: 0, lockedUntilMs: null };
    const parsed = JSON.parse(raw) as Partial<FailureState>;
    const lockedUntilMs =
      typeof parsed.lockedUntilMs === 'number' && parsed.lockedUntilMs > Date.now()
        ? parsed.lockedUntilMs
        : null;
    const count =
      lockedUntilMs !== null
        ? 0
        : typeof parsed.count === 'number' && parsed.count >= 0
          ? parsed.count
          : 0;
    return { count, lockedUntilMs };
  } catch {
    return { count: 0, lockedUntilMs: null };
  }
}

async function writeFailureState(state: FailureState): Promise<void> {
  if (state.count === 0 && state.lockedUntilMs === null) {
    await deleteLockItem(FAILURES_KEY);
    return;
  }
  await writeLockItem(FAILURES_KEY, JSON.stringify(state));
}

export async function clearPinFailureState(): Promise<void> {
  await writeFailureState({ count: 0, lockedUntilMs: null });
}

export async function getActiveLockoutUntilMs(): Promise<number | null> {
  const state = await readFailureState();
  return state.lockedUntilMs;
}

/**
 * Loads the persisted app-wide lock configuration.
 */
export async function getAppLockConfig(): Promise<AppLockConfig> {
  if (!isAppLockSupported()) {
    return DEFAULT_APP_LOCK_CONFIG;
  }
  try {
    const raw = await readLockItem(CONFIG_KEY);
    if (!raw) return DEFAULT_APP_LOCK_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    const pinLength: PinLength = parsed.pinLength === 6 ? 6 : 4;
    const pinEnabled = Boolean(parsed.pinEnabled);
    if (pinEnabled) {
      const hash = await readLockItem(PIN_HASH_KEY);
      if (!hash) {
        return DEFAULT_APP_LOCK_CONFIG;
      }
    }
    return {
      pinEnabled,
      biometricEnabled: pinEnabled && Boolean(parsed.biometricEnabled),
      pinLength,
    };
  } catch {
    return DEFAULT_APP_LOCK_CONFIG;
  }
}

/**
 * Hashes and stores a new numeric PIN, enabling App Lock while preserving existing biometric preference.
 */
export async function setupAppPin(
  pin: string,
  pinLength: PinLength,
): Promise<AppLockConfig> {
  if (!isAppLockSupported()) {
    throw new Error('App Lock is not supported on this platform.');
  }
  if (!/^\d+$/.test(pin) || pin.length !== pinLength) {
    throw new Error(`PIN must be exactly ${pinLength} digits.`);
  }

  const salt = await generateSaltHex();
  const digest = await hashPin(pin, salt);
  await writeLockItem(PIN_HASH_KEY, `${salt}:${digest}`);
  await clearPinFailureState();

  const current = await getAppLockConfig();
  const next: AppLockConfig = {
    pinEnabled: true,
    biometricEnabled: current.biometricEnabled,
    pinLength,
  };
  await saveConfig(next);
  return next;
}

/**
 * Verifies a candidate PIN against the salted SHA-256 digest and enforces attempt cooldowns.
 */
export async function verifyAppPin(pin: string): Promise<PinVerificationResult> {
  if (!isAppLockSupported()) {
    return { ok: false };
  }

  const failureState = await readFailureState();
  if (failureState.lockedUntilMs && failureState.lockedUntilMs > Date.now()) {
    return { ok: false, lockedUntilMs: failureState.lockedUntilMs };
  }

  const stored = await readLockItem(PIN_HASH_KEY);
  if (!stored) {
    return { ok: false };
  }
  const sepIndex = stored.indexOf(':');
  if (sepIndex <= 0) {
    return { ok: false };
  }

  const salt = stored.slice(0, sepIndex);
  const expectedDigest = stored.slice(sepIndex + 1);
  const candidateDigest = await hashPin(pin, salt);

  if (constantTimeEqual(candidateDigest, expectedDigest)) {
    await clearPinFailureState();
    return { ok: true };
  }

  const nextCount = failureState.count + 1;
  if (nextCount >= MAX_PIN_ATTEMPTS) {
    const lockedUntilMs = Date.now() + LOCKOUT_DURATION_MS;
    await writeFailureState({ count: 0, lockedUntilMs });
    return { ok: false, remainingAttempts: 0, lockedUntilMs };
  }

  await writeFailureState({ count: nextCount, lockedUntilMs: null });
  return { ok: false, remainingAttempts: MAX_PIN_ATTEMPTS - nextCount };
}

/**
 * Disables App Lock and wipes the stored PIN hash and failure state.
 */
export async function disableAppLock(): Promise<AppLockConfig> {
  await deleteLockItem(PIN_HASH_KEY);
  await clearPinFailureState();
  await saveConfig(DEFAULT_APP_LOCK_CONFIG);
  return DEFAULT_APP_LOCK_CONFIG;
}

/**
 * Enables or disables biometric unlock (requires PIN lock to be enabled first).
 */
export async function setBiometricUnlockEnabled(
  enabled: boolean,
): Promise<AppLockConfig> {
  const current = await getAppLockConfig();
  if (enabled && !current.pinEnabled) {
    throw new Error('Enable PIN lock before activating biometric unlock.');
  }
  const next: AppLockConfig = {
    ...current,
    biometricEnabled: current.pinEnabled ? enabled : false,
  };
  await saveConfig(next);
  return next;
}

/**
 * Inspects device biometric hardware, enrollment, and preferred label.
 */
export async function getBiometricStatus(): Promise<BiometricStatus> {
  if (!isBiometricModuleSupported() || !LocalAuth) {
    return {
      isModuleAvailable: false,
      hasHardware: false,
      isEnrolled: false,
      label: 'Fingerprint',
    };
  }

  try {
    const [hasHardware, isEnrolled, types] = await Promise.all([
      LocalAuth.hasHardwareAsync(),
      LocalAuth.isEnrolledAsync(),
      LocalAuth.supportedAuthenticationTypesAsync(),
    ]);

    const AuthType = LocalAuth.AuthenticationType;
    let label = 'Biometrics';
    if (types.includes(AuthType.FINGERPRINT)) {
      label = 'Fingerprint';
    } else if (types.includes(AuthType.FACIAL_RECOGNITION)) {
      label = Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock';
    }

    return {
      isModuleAvailable: true,
      hasHardware,
      isEnrolled,
      label,
    };
  } catch {
    return {
      isModuleAvailable: false,
      hasHardware: false,
      isEnrolled: false,
      label: 'Fingerprint',
    };
  }
}

/**
 * Triggers the native OS biometric prompt (without device passcode fallback so the app PIN keypad handles fallback).
 */
export async function authenticateWithBiometrics(
  promptMessage = 'Unlock BudgetBuddy',
): Promise<{ success: boolean; error?: string }> {
  if (!isBiometricModuleSupported() || !LocalAuth) {
    return { success: false, error: 'Biometrics unavailable in this build.' };
  }
  try {
    const res = await LocalAuth.authenticateAsync({
      promptMessage,
      cancelLabel: 'Use PIN',
      fallbackLabel: 'Use PIN',
      disableDeviceFallback: true,
    });
    if (res.success) {
      await clearPinFailureState();
      return { success: true };
    }
    return { success: false, error: res.error };
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : 'Biometric authentication failed.',
    };
  }
}
