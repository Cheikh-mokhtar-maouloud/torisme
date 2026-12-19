import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { send, setToken } from './api';

export type User = { id: string; name: string; role: string; language?: string };

type Ctx = {
  user: User | null;
  ready: boolean;
  login: (login: string, password: string) => Promise<void>;
  register: (d: { name: string; login: string; password: string; nationality?: string; language?: string }) => Promise<void>;
  logout: () => Promise<void>;
  /** Places chosen for the personal trip planner. */
  plan: string[];
  togglePlan: (placeId: string) => void;
  clearPlan: () => void;
};

const Session = createContext<Ctx>(null as unknown as Ctx);

/**
 * The login token is kept in the phone's secure storage (iOS Keychain / Android Keystore),
 * not in plain AsyncStorage where other code or a backup could read it.
 * (The web preview has no secure storage and falls back to AsyncStorage.)
 */
const tokenStore = {
  get: () => (Platform.OS === 'web' ? AsyncStorage.getItem('token') : SecureStore.getItemAsync('token')),
  set: (t: string) => (Platform.OS === 'web' ? AsyncStorage.setItem('token', t) : SecureStore.setItemAsync('token', t)),
  clear: () => (Platform.OS === 'web' ? AsyncStorage.removeItem('token') : SecureStore.deleteItemAsync('token')),
};

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [plan, setPlan] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const [[, u], [, p]] = await AsyncStorage.multiGet(['user', 'plan']);
      const token = await tokenStore.get().catch(() => null);
      AsyncStorage.removeItem('token'); // remove any copy left by older versions
      if (token && u) {
        setToken(token);
        setUser(JSON.parse(u));
      }
      if (p) setPlan(JSON.parse(p));
      setReady(true);
    })();
  }, []);

  const save = useCallback(async (r: { token: string; user: User }) => {
    setToken(r.token);
    setUser(r.user);
    await tokenStore.set(r.token);
    await AsyncStorage.setItem('user', JSON.stringify(r.user));
  }, []);

  const login = useCallback(
    async (login: string, password: string) => save(await send('/api/auth/login', 'POST', { login, password })),
    [save]
  );

  const register = useCallback<Ctx['register']>(
    async ({ login, ...d }) => {
      const id = login.includes('@') ? { email: login } : { phone: login };
      save(await send('/api/auth/register', 'POST', { ...d, ...id }));
    },
    [save]
  );

  const logout = useCallback(async () => {
    // Revoke the session on the server too, so a copied token stops working
    await send('/api/auth/logout', 'POST').catch(() => {});
    setToken(null);
    setUser(null);
    await tokenStore.clear().catch(() => {});
    await AsyncStorage.removeItem('user');
  }, []);

  const togglePlan = useCallback((id: string) => {
    setPlan((p) => {
      const next = p.includes(id) ? p.filter((x) => x !== id) : [...p, id];
      AsyncStorage.setItem('plan', JSON.stringify(next));
      return next;
    });
  }, []);

  const clearPlan = useCallback(() => {
    setPlan([]);
    AsyncStorage.removeItem('plan');
  }, []);

  const value = useMemo(
    () => ({ user, ready, login, register, logout, plan, togglePlan, clearPlan }),
    [user, ready, login, register, logout, plan, togglePlan, clearPlan]
  );
  return <Session.Provider value={value}>{children}</Session.Provider>;
}

export const useSession = () => useContext(Session);
