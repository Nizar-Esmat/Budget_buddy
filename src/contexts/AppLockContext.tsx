import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { AppLockConfig, BiometricStatus, PinLength } from '@/types';
import {
  authenticateWithBiometrics,
  DEFAULT_APP_LOCK_CONFIG,
  disableAppLock,
  getAppLockConfig,
  getBiometricStatus,
  PinVerificationResult,
  setBiometricUnlockEnabled,
  setupAppPin,
  verifyAppPin,
} from '@/services/appLock';

const DEFAULT_BIOMETRIC_STATUS: BiometricStatus = {
  isModuleAvailable: false,
  hasHardware: false,
  isEnrolled: false,
  label: 'Fingerprint',
};

interface AppLockContextValue {
  ready: boolean;
  config: AppLockConfig;
  isLocked: boolean;
  biometricStatus: BiometricStatus;
  unlockWithPin: (pin: string) => Promise<PinVerificationResult>;
  unlockWithBiometrics: () => Promise<boolean>;
  enablePin: (pin: string, pinLength: PinLength) => Promise<void>;
  disableLock: () => Promise<void>;
  toggleBiometrics: (enabled: boolean) => Promise<void>;
  refreshBiometricStatus: () => Promise<BiometricStatus>;
}

const AppLockContext = createContext<AppLockContextValue>({
  ready: false,
  config: DEFAULT_APP_LOCK_CONFIG,
  isLocked: false,
  biometricStatus: DEFAULT_BIOMETRIC_STATUS,
  unlockWithPin: async () => ({ ok: false }),
  unlockWithBiometrics: async () => false,
  enablePin: async () => {},
  disableLock: async () => {},
  toggleBiometrics: async () => {},
  refreshBiometricStatus: async () => DEFAULT_BIOMETRIC_STATUS,
});

export function AppLockProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState<AppLockConfig>(DEFAULT_APP_LOCK_CONFIG);
  const [isLocked, setIsLocked] = useState(false);
  const [biometricStatus, setBiometricStatus] = useState<BiometricStatus>(
    DEFAULT_BIOMETRIC_STATUS,
  );

  useEffect(() => {
    let mounted = true;
    Promise.all([getAppLockConfig(), getBiometricStatus()])
      .then(([loadedConfig, bioStatus]) => {
        if (!mounted) return;
        setConfig(loadedConfig);
        setBiometricStatus(bioStatus);
        // Lock strictly on cold launch when PIN lock is active
        setIsLocked(loadedConfig.pinEnabled);
        setReady(true);
      })
      .catch(() => {
        if (!mounted) return;
        setReady(true);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const refreshBiometricStatus = useCallback(async () => {
    const status = await getBiometricStatus();
    setBiometricStatus(status);
    return status;
  }, []);

  const unlockWithPin = useCallback(async (pin: string) => {
    const result = await verifyAppPin(pin);
    if (result.ok) {
      setIsLocked(false);
    }
    return result;
  }, []);

  const unlockWithBiometrics = useCallback(async () => {
    const res = await authenticateWithBiometrics('Unlock BudgetBuddy');
    if (res.success) {
      setIsLocked(false);
      return true;
    }
    return false;
  }, []);

  const enablePin = useCallback(async (pin: string, pinLength: PinLength) => {
    const updated = await setupAppPin(pin, pinLength);
    setConfig(updated);
    setIsLocked(false);
  }, []);

  const disableLock = useCallback(async () => {
    const updated = await disableAppLock();
    setConfig(updated);
    setIsLocked(false);
  }, []);

  const toggleBiometrics = useCallback(async (enabled: boolean) => {
    const updated = await setBiometricUnlockEnabled(enabled);
    setConfig(updated);
  }, []);

  return (
    <AppLockContext.Provider
      value={{
        ready,
        config,
        isLocked,
        biometricStatus,
        unlockWithPin,
        unlockWithBiometrics,
        enablePin,
        disableLock,
        toggleBiometrics,
        refreshBiometricStatus,
      }}
    >
      {children}
    </AppLockContext.Provider>
  );
}

export const useAppLock = () => useContext(AppLockContext);
