import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

const adminApi = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

function processQueue(error: unknown, token: string | null = null) {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token!);
    }
  });
  failedQueue = [];
}

// Request interceptor: attach admin JWT access token
adminApi.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('adminAccessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: handle 401 and attempt token refresh
adminApi.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // If not a 401 or already retried, reject immediately
    if (error.response?.status !== 401 || originalRequest._retry) {
      return Promise.reject(error);
    }

    // Don't attempt refresh for admin auth endpoints
    const url = originalRequest.url || '';
    if (url.includes('/admin/login') || url.includes('/admin/refresh')) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      // Queue the request until refresh completes
      return new Promise<string>((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((token) => {
        originalRequest.headers.Authorization = `Bearer ${token}`;
        return adminApi(originalRequest);
      });
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const refreshToken = localStorage.getItem('adminRefreshToken');
      if (!refreshToken) {
        throw new Error('No admin refresh token available');
      }

      const response = await axios.post(`${BASE_URL}/admin/refresh`, {
        refreshToken,
      });

      const { accessToken, refreshToken: newRefreshToken } = response.data;

      localStorage.setItem('adminAccessToken', accessToken);
      localStorage.setItem('adminRefreshToken', newRefreshToken);

      processQueue(null, accessToken);

      originalRequest.headers.Authorization = `Bearer ${accessToken}`;
      return adminApi(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError, null);

      // Clear admin tokens and redirect to admin login
      localStorage.removeItem('adminAccessToken');
      localStorage.removeItem('adminRefreshToken');
      localStorage.removeItem('adminUser');
      window.location.href = '/admin/login';

      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);

// --- Interfaces ---

export interface AdminTokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AdminUser {
  id: string;
  email: string;
  role: 'super_admin';
}

export interface AdminLoginResponse {
  accessToken: string;
  refreshToken: string;
  admin: AdminUser;
}

export interface SystemStatistics {
  totalUsers: number;
  totalFiles: number;
  totalStorageBytes: number;
  usersLast30Days: number;
  filesLast30Days: number;
}

export interface UserListItem {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  fileCount: number;
  totalStorage: number;
  status: string;
}

export interface UserDetail extends UserListItem {
  updatedAt: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface UsersQueryParams {
  search?: string;
  sortBy?: 'name' | 'email' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface FileListItem {
  id: string;
  originalFilename: string;
  fileSize: number;
  mimeType: string;
  createdAt: string;
  ownerEmail: string;
}

export interface FilesQueryParams {
  search?: string;
  userId?: string;
  sortBy?: 'name' | 'size' | 'date' | 'owner';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface AuditLogItem {
  id: string;
  userId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  ipAddress: string;
  timestamp: string;
}

export interface AuditLogsQueryParams {
  userId?: string;
  action?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

// --- Service Methods ---

const adminService = {
  async login(email: string, password: string): Promise<AdminLoginResponse> {
    const response = await adminApi.post<AdminLoginResponse>('/admin/login', {
      email,
      password,
    });
    return response.data;
  },

  async logout(refreshToken: string): Promise<void> {
    await adminApi.post('/admin/logout', { refreshToken });
  },

  async refresh(refreshToken: string): Promise<AdminTokenPair> {
    const response = await adminApi.post<AdminTokenPair>('/admin/refresh', {
      refreshToken,
    });
    return response.data;
  },

  async getStatistics(): Promise<SystemStatistics> {
    const response = await adminApi.get<SystemStatistics>('/admin/statistics');
    return response.data;
  },

  async getUsers(params?: UsersQueryParams): Promise<PaginatedResult<UserListItem>> {
    const response = await adminApi.get<PaginatedResult<UserListItem>>('/admin/users', {
      params,
    });
    return response.data;
  },

  async getUserById(id: string): Promise<UserDetail> {
    const response = await adminApi.get<UserDetail>(`/admin/users/${id}`);
    return response.data;
  },

  async updateUserStatus(id: string, status: 'active' | 'disabled'): Promise<void> {
    await adminApi.patch(`/admin/users/${id}/status`, { status });
  },

  async getFiles(params?: FilesQueryParams): Promise<PaginatedResult<FileListItem>> {
    const response = await adminApi.get<PaginatedResult<FileListItem>>('/admin/files', {
      params,
    });
    return response.data;
  },

  async getAuditLogs(params?: AuditLogsQueryParams): Promise<PaginatedResult<AuditLogItem>> {
    const response = await adminApi.get<PaginatedResult<AuditLogItem>>('/admin/audit-logs', {
      params,
    });
    return response.data;
  },
};

export default adminService;
