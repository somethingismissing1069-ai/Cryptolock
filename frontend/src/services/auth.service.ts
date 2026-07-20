import api from './api';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  name: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  storageUsed: number;
}

const authService = {
  async login(data: LoginRequest): Promise<TokenPair> {
    const response = await api.post<TokenPair>('/auth/login', data);
    return response.data;
  },

  async register(data: RegisterRequest): Promise<{ userId: string }> {
    const response = await api.post<{ userId: string }>('/auth/register', data);
    return response.data;
  },

  async logout(): Promise<void> {
    await api.post('/auth/logout');
  },

  async refresh(refreshToken: string): Promise<TokenPair> {
    const response = await api.post<TokenPair>('/auth/refresh', { refreshToken });
    return response.data;
  },

  async changePassword(data: ChangePasswordRequest): Promise<void> {
    await api.post('/auth/change-password', data);
  },

  async forgotPassword(data: ForgotPasswordRequest): Promise<void> {
    await api.post('/auth/forgot-password', data);
  },

  async resetPassword(data: ResetPasswordRequest): Promise<void> {
    await api.post('/auth/reset-password', data);
  },
};

export default authService;
