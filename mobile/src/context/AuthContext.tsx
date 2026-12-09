import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  clearStoredTokens,
  fetchCurrentUser,
  getStoredTokens,
  googleLoginUser,
  loginUser,
  logoutUser,
  registerUser,
  verifyOtpChallenge,
  type AuthUser,
  type Gender,
} from '../api/client';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  loginWithGoogle: (payload: {
    id_token?: string;
    access_token?: string;
    role?: 'seeker' | 'owner';
  }) => Promise<AuthUser>;
  loginWithOtp: (target: string, code: string) => Promise<AuthUser>;
  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    role?: 'seeker' | 'owner';
    gender?: Gender;
    phone_number?: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const tokens = await getStoredTokens();
    if (!tokens) {
      setUser(null);
      return;
    }
    try {
      const me = await fetchCurrentUser();
      setUser(me);
    } catch {
      await clearStoredTokens();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refreshProfile().finally(() => setIsLoading(false));
  }, [refreshProfile]);

  const login = async (email: string, password: string) => {
    const res = await loginUser({ email, password });
    setUser(res.user);
    return res.user;
  };

  const loginWithOtp = async (target: string, code: string) => {
    const res = await verifyOtpChallenge({ target, code, purpose: 'login' });
    if (!res.user) {
      throw new Error('Could not complete OTP sign-in.');
    }
    setUser(res.user);
    return res.user;
  };

  const loginWithGoogle = async (payload: {
    id_token?: string;
    access_token?: string;
    role?: 'seeker' | 'owner';
  }) => {
    const res = await googleLoginUser(payload);
    setUser(res.user);
    return res.user;
  };

  const register = async (payload: {
    email: string;
    password: string;
    full_name: string;
    role?: 'seeker' | 'owner';
    gender?: Gender;
    phone_number?: string;
  }) => {
    const res = await registerUser({
      ...payload,
      role: payload.role || 'seeker',
    });
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    await logoutUser();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        loginWithGoogle,
        loginWithOtp,
        register,
        logout,
        refreshProfile,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
