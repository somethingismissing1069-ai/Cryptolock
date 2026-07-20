import { useState, useEffect, useCallback } from 'react';
import fileService, { type FileMetadata, type PaginatedFileList, type FileListParams } from '../services/file.service';

interface UseFilesOptions extends FileListParams {}

interface UseFilesReturn {
  files: FileMetadata[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * Hook for fetching file data with caching and configurable query params.
 */
export function useFiles(options: UseFilesOptions = {}): UseFilesReturn {
  const [data, setData] = useState<PaginatedFileList | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchFiles = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fileService.listFiles(options);
      setData(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to fetch files';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [
    options.search,
    options.sortBy,
    options.sortOrder,
    options.page,
    options.pageSize,
  ]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  return {
    files: data?.files ?? [],
    total: data?.total ?? 0,
    page: data?.page ?? 1,
    pageSize: data?.pageSize ?? 20,
    totalPages: data?.totalPages ?? 0,
    isLoading,
    error,
    refetch: fetchFiles,
  };
}

/**
 * Hook specifically for fetching recent files (5 most recent).
 */
export function useRecentFiles() {
  return useFiles({
    sortBy: 'date',
    sortOrder: 'desc',
    pageSize: 5,
  });
}

export default useFiles;
