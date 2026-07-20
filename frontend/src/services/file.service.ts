import api from './api';

export interface FileMetadata {
  id: string;
  originalFilename: string;
  sanitizedFilename: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
  updatedAt: string;
}

export interface FileUploadResult {
  id: string;
  originalFilename: string;
  sanitizedFilename: string;
  size: number;
  mimeType: string;
  createdAt: string;
}

export interface PaginatedFileList {
  files: FileMetadata[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface FileListParams {
  search?: string;
  sortBy?: 'name' | 'size' | 'date';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

const fileService = {
  async upload(
    files: File[],
    onProgress?: (percent: number) => void
  ): Promise<FileUploadResult[]> {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('files', file);
    });

    const response = await api.post<FileUploadResult[]>('/files/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(percent);
        }
      },
    });

    return response.data;
  },

  async listFiles(params?: FileListParams): Promise<PaginatedFileList> {
    const response = await api.get<PaginatedFileList>('/files', { params });
    return response.data;
  },

  async getFile(fileId: string): Promise<FileMetadata> {
    const response = await api.get<FileMetadata>(`/files/${fileId}`);
    return response.data;
  },

  async downloadFile(fileId: string): Promise<Blob> {
    const response = await api.get(`/files/${fileId}/download`, {
      responseType: 'blob',
    });
    return response.data as Blob;
  },

  async renameFile(fileId: string, filename: string): Promise<FileMetadata> {
    const response = await api.put<FileMetadata>(`/files/${fileId}`, { filename });
    return response.data;
  },

  async deleteFile(fileId: string): Promise<void> {
    await api.delete(`/files/${fileId}`);
  },
};

export default fileService;
