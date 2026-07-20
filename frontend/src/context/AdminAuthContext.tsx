import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import axios from 'axios';

export interface AdminUser {
  id: string;
  email: string;
  role: 'super_admin';
}

export interface AdminAuthContextType {
  admin: AdminUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const accessToken = localStorage.getItem('adminAccessToken');
    const storedAdmin = localStorage.getItem('adminUser');

    if (accessToken && storedAdmin) {
      try {
        setAdmin(JSON.parse(storedAdmin));
      } catch {
        localStorage.removeItem('adminAccessToken');
        localStorage.removeItem('adminRefreshToken');
        localStorage.removeItem('adminUser');
      }
    }

    setIsLoading(false);
  }, []);

  const login = async (email: string, password: string): Promise<void> => {
    const response = await axios.post(`${BASE_URL}/admin/login`, { email, password });
    const { accessToken, refreshToken } = response.data;

    // Decode the JWT payload to get admin user info (sub = id, email, role)
    const payload = JSON.parse(atob(accessToken.split('.')[1]));
    const adminData: AdminUser = {
      id: payload.sub,
      email: payload.email,
      role: 'super_admin',
    };

    localStorage.setItem('adminAccessToken', accessToken);
    localStorage.setItem('adminRefreshToken', refreshToken);
    localStorage.setItem('adminUser', JSON.stringify(adminData));
    setAdmin(adminData);
  };

  const logout = async (): Promise<void> => {
    try {
      const accessToken = localStorage.getItem('adminAccessToken');
      const refreshToken = localStorage.getItem('adminRefreshToken');

      if (accessToken && refreshToken) {
        await axios.post(
          `${BASE_URL}/admin/logout`,
          { refreshToken },
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
      }
    } catch {
      // Silently ignore logout API errors — we clear local state regardless
    } finally {
      localStorage.removeItem('adminAccessToken');
      localStorage.removeItem('adminRefreshToken');
      localStorage.removeItem('adminUser');
      setAdmin(null);
    }
  };

  const isAuthenticated = admin !== null;

  return (
    <AdminAuthContext.Provider value={{ admin, isAuthenticated, isLoading, login, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextType {
  const context = useContext(AdminAuthContext);
  if (context === undefined) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
}

export default AdminAuthContext;
