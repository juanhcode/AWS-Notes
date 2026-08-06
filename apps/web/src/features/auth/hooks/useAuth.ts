import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { apiClient, setAccessToken, ApiClientError } from '../../../lib/apiClient';
import { RegisterInput, LoginInput } from '@notas/shared';

interface User {
  id: string;
  email: string;
  displayName: string | null;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (credentials: LoginInput) => Promise<void>;
  register: (data: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Session recovery on app load
  useEffect(() => {
    const recoverSession = async () => {
      try {
        // Try to refresh and get access token
        const refreshResponse = await apiClient<{ accessToken: string }>('/api/auth/refresh', {
          method: 'POST',
        });
        
        setAccessToken(refreshResponse.accessToken);

        // Get user data
        const userResponse = await apiClient<{ user: User }>('/api/me');
        setUser(userResponse.user);
      } catch (error) {
        // No valid session, stay logged out
        setAccessToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    recoverSession();
  }, []);

  const login = async (credentials: LoginInput) => {
    const response = await apiClient<{ user: User; accessToken: string }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: credentials,
      },
    );

    setAccessToken(response.accessToken);
    setUser(response.user);
  };

  const register = async (data: RegisterInput) => {
    const response = await apiClient<{ user: User; accessToken: string }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: data,
      },
    );

    setAccessToken(response.accessToken);
    setUser(response.user);
  };

  const logout = async () => {
    try {
      await apiClient('/api/auth/logout', {
        method: 'POST',
      });
    } catch (error) {
      // Ignore logout errors
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
