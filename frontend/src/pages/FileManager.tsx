import { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import {
  Squares2X2Icon,
  ListBulletIcon,
  ArrowUpTrayIcon,
} from '@heroicons/react/24/outline';
import { Link } from 'react-router-dom';
import fileService, { type FileMetadata, type FileListParams } from '../services/file.service';
import FileCard from '../components/FileCard';
import FilePreview from '../components/FilePreview';
import SearchBar from '../components/SearchBar';
import SortControl, { type SortField, type SortDirection } from '../components/SortControl';
import Pagination from '../components/Pagination';

export default function FileManager() {
  const [files, setFiles] = useState<FileMetadata[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('date');
  const [sortOrder, setSortOrder] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [previewFile, setPreviewFile] = useState<FileMetadata | null>(null);

  // Rename dialog state
  const [renameFile, setRenameFile] = useState<FileMetadata | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameLoading, setRenameLoading] = useState(false);

  // Delete dialog state
  const [deleteFile, setDeleteFile] = useState<FileMetadata | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const fetchFiles = useCallback(async () => {
    setLoading(true);
    try {
      const params: FileListParams = {
        sortBy,
        sortOrder,
        page,
        pageSize,
      };
      if (search.trim()) {
        params.search = search.trim();
      }
      const result = await fileService.listFiles(params);
      setFiles(result.files);
      setTotal(result.total);
      setTotalPages(result.totalPages);
    } catch {
      toast.error('Failed to load files');
    } finally {
      setLoading(false);
    }
  }, [search, sortBy, sortOrder, page, pageSize]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [search, sortBy, sortOrder, pageSize]);

  function handleSortChange(field: SortField, order: SortDirection) {
    setSortBy(field);
    setSortOrder(order);
  }

  function handlePageSizeChange(size: number) {
    setPageSize(size);
  }

  // Download
  async function handleDownload(file: FileMetadata) {
    try {
      const blob = await fileService.downloadFile(file.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.originalFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${file.originalFilename}`);
    } catch {
      toast.error('Failed to download file');
    }
  }

  // Rename
  function handleRenameClick(file: FileMetadata) {
    setRenameFile(file);
    setRenameValue(file.originalFilename);
  }

  async function handleRenameSubmit() {
    if (!renameFile || !renameValue.trim()) return;
    setRenameLoading(true);
    try {
      await fileService.renameFile(renameFile.id, renameValue.trim());
      toast.success('File renamed successfully');
      setRenameFile(null);
      fetchFiles();
    } catch {
      toast.error('Failed to rename file');
    } finally {
      setRenameLoading(false);
    }
  }

  // Delete
  function handleDeleteClick(file: FileMetadata) {
    setDeleteFile(file);
  }

  async function handleDeleteConfirm() {
    if (!deleteFile) return;
    setDeleteLoading(true);
    try {
      await fileService.deleteFile(deleteFile.id);
      toast.success('File deleted successfully');
      setDeleteFile(null);
      fetchFiles();
    } catch {
      toast.error('Failed to delete file');
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="dark:bg-gray-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">File Manager</h1>
          <Link
            to="/upload"
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
          >
            <ArrowUpTrayIcon className="h-4 w-4" />
            Upload Files
          </Link>
        </div>

        {/* Controls */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 mb-6">
          <div className="flex flex-col lg:flex-row lg:items-center gap-4">
            <div className="flex-1 max-w-md">
              <SearchBar value={search} onChange={setSearch} />
            </div>
            <div className="flex items-center gap-4 flex-wrap">
              <SortControl
                sortBy={sortBy}
                sortOrder={sortOrder}
                onSortChange={handleSortChange}
              />
              <div className="flex items-center border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-2 ${
                    viewMode === 'grid'
                      ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300'
                      : 'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700'
                  }`}
                  aria-label="Grid view"
                  title="Grid view"
                >
                  <Squares2X2Icon className="h-5 w-5" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-2 ${
                    viewMode === 'list'
                      ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300'
                      : 'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700'
                  }`}
                  aria-label="List view"
                  title="List view"
                >
                  <ListBulletIcon className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* File listing */}
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
          </div>
        ) : files.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-gray-500 dark:text-gray-400 text-lg">
              {search ? 'No files match your search' : 'No files uploaded yet'}
            </p>
            {!search && (
              <Link
                to="/upload"
                className="mt-4 inline-flex items-center gap-2 text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 font-medium"
              >
                <ArrowUpTrayIcon className="h-4 w-4" />
                Upload your first file
              </Link>
            )}
          </div>
        ) : (
          <>
            {viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {files.map((file) => (
                  <FileCard
                    key={file.id}
                    file={file}
                    viewMode="grid"
                    onPreview={setPreviewFile}
                    onRename={handleRenameClick}
                    onDelete={handleDeleteClick}
                    onDownload={handleDownload}
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {files.map((file) => (
                  <FileCard
                    key={file.id}
                    file={file}
                    viewMode="list"
                    onPreview={setPreviewFile}
                    onRename={handleRenameClick}
                    onDelete={handleDeleteClick}
                    onDownload={handleDownload}
                  />
                ))}
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="mt-6">
                <Pagination
                  currentPage={page}
                  totalPages={totalPages}
                  pageSize={pageSize}
                  total={total}
                  onPageChange={setPage}
                  onPageSizeChange={handlePageSizeChange}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Preview modal */}
      {previewFile && (
        <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />
      )}

      {/* Rename dialog */}
      {renameFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setRenameFile(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Rename file"
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Rename File</h2>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              placeholder="Enter new filename"
              aria-label="New filename"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRenameSubmit();
                if (e.key === 'Escape') setRenameFile(null);
              }}
            />
            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => setRenameFile(null)}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleRenameSubmit}
                disabled={renameLoading || !renameValue.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {renameLoading ? 'Renaming...' : 'Rename'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      {deleteFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setDeleteFile(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Delete file confirmation"
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Delete File</h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
              Are you sure you want to delete{' '}
              <span className="font-medium text-gray-900 dark:text-white">{deleteFile.originalFilename}</span>?
              This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteFile(null)}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={deleteLoading}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {deleteLoading ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
