import { useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import UploadDropZone from '../components/UploadDropZone';
import ProgressBar from '../components/ProgressBar';
import fileService from '../services/file.service';

interface FileUploadState {
  file: File;
  percent: number;
  status: 'uploading' | 'success' | 'error';
  errorMessage?: string;
}

const MAX_FILES = 20;

export default function Upload() {
  const [uploads, setUploads] = useState<FileUploadState[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  const handleFilesSelected = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;

      if (files.length > MAX_FILES) {
        toast.error(`Maximum ${MAX_FILES} files allowed per upload. Only the first ${MAX_FILES} will be uploaded.`);
        files = files.slice(0, MAX_FILES);
      }

      // Initialize upload states
      const initialStates: FileUploadState[] = files.map((file) => ({
        file,
        percent: 0,
        status: 'uploading',
      }));

      setUploads((prev) => [...prev, ...initialStates]);
      setIsUploading(true);

      // Track the start index so we can update the right entries
      const startIndex = uploads.length;

      try {
        const results = await fileService.upload(files, (percent) => {
          // Update all current batch files with the overall progress
          setUploads((prev) =>
            prev.map((item, idx) => {
              if (idx >= startIndex && idx < startIndex + files.length && item.status === 'uploading') {
                return { ...item, percent };
              }
              return item;
            })
          );
        });

        // Mark each file as success or error based on results
        setUploads((prev) =>
          prev.map((item, idx) => {
            if (idx >= startIndex && idx < startIndex + files.length) {
              const resultIdx = idx - startIndex;
              if (results[resultIdx]) {
                toast.success(`"${item.file.name}" uploaded successfully`);
                return { ...item, percent: 100, status: 'success' };
              }
              toast.error(`"${item.file.name}" failed to upload`);
              return { ...item, status: 'error', errorMessage: 'Upload failed' };
            }
            return item;
          })
        );
      } catch (error: unknown) {
        // Mark all files in this batch as failed
        const errorMsg = error instanceof Error ? error.message : 'Upload failed';
        setUploads((prev) =>
          prev.map((item, idx) => {
            if (idx >= startIndex && idx < startIndex + files.length && item.status === 'uploading') {
              toast.error(`"${item.file.name}" failed: ${errorMsg}`);
              return { ...item, status: 'error', errorMessage: errorMsg };
            }
            return item;
          })
        );
      } finally {
        setIsUploading(false);
      }
    },
    [uploads.length]
  );

  const clearCompleted = () => {
    setUploads((prev) => prev.filter((u) => u.status === 'uploading'));
  };

  const hasCompletedUploads = uploads.some((u) => u.status !== 'uploading');

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Upload Files</h1>
          <p className="mt-2 text-gray-600 dark:text-gray-300">
            Drag and drop your files or click to browse. Files are encrypted before storage.
          </p>
        </div>

        <UploadDropZone
          onFilesSelected={handleFilesSelected}
          maxFiles={MAX_FILES}
          disabled={isUploading}
        />

        {/* Upload progress list */}
        {uploads.length > 0 && (
          <div className="mt-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
                Uploads ({uploads.filter((u) => u.status === 'success').length}/{uploads.length})
              </h2>
              {hasCompletedUploads && !isUploading && (
                <button
                  onClick={clearCompleted}
                  className="text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 underline"
                >
                  Clear completed
                </button>
              )}
            </div>
            <div className="space-y-2 bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-200 dark:border-gray-700">
              {uploads.map((upload, idx) => (
                <ProgressBar
                  key={`${upload.file.name}-${idx}`}
                  filename={upload.file.name}
                  percent={upload.percent}
                  status={upload.status}
                  errorMessage={upload.errorMessage}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
