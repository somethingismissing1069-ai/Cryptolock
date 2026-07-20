import { useAuth as useAuthContext } from '../context/AuthContext';
import { useState, useEffect } from 'react';
import api from '../services/api';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  storageUsed: number;
}

/**
 * Hook for accessing auth state and fetching the full user profile.
 * Wraps the AuthContext and adds profile fetching with storage info.
 */
export function useAuth() {
  const auth = useAuthContext();
  return auth;
}

/**
 * Hook for fetching the full user profile including storage usage.
 */
export function useUserProfile() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get<UserProfile>('/user/profile');
      setProfile(response.data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to fetch profile';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  return { profile, isLoading, error, refetch: fetchProfile };
}

export default useAuth;
