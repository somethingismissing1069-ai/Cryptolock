import {
  DocumentIcon,
  PhotoIcon,
  DocumentTextIcon,
  FilmIcon,
  MusicalNoteIcon,
  ArchiveBoxIcon,
  LockClosedIcon,
  PencilIcon,
  TrashIcon,
  EyeIcon,
  ArrowDownTrayIcon,
} from '@heroicons/react/24/outline';
import { formatFileSize, formatDate } from '../utils/format';
import type { FileMetadata } from '../services/file.service';

interface FileCardProps {
  file: FileMetadata;
  viewMode: 'grid' | 'list';
  onPreview: (file: FileMetadata) => void;
  onRename: (file: FileMetadata) => void;
  onDelete: (file: FileMetadata) => void;
  onDownload: (file: FileMetadata) => void;
}

function getFileIcon(mimeType: string) {
  if (mimeType.startsWith('image/')) return PhotoIcon;
  if (mimeType.startsWith('video/')) return FilmIcon;
  if (mimeType.startsWith('audio/')) return MusicalNoteIcon;
  if (mimeType === 'application/pdf') return DocumentTextIcon;
  if (mimeType.startsWith('text/')) return DocumentTextIcon;
  if (mimeType.includes('zip') || mimeType.includes('tar') || mimeType.includes('rar'))
    return ArchiveBoxIcon;
  return DocumentIcon;
}

function isPreviewable(mimeType: string): boolean {
  const previewable = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'text/plain',
  ];
  return previewable.includes(mimeType);
}

export default function FileCard({
  file,
  viewMode,
  onPreview,
  onRename,
  onDelete,
  onDownload,
}: FileCardProps) {
  const Icon = getFileIcon(file.mimeType);

  if (viewMode === 'list') {
    return (
      <div className="flex items-center gap-4 px-4 py-3 bg-white border border-gray-200 rounded-lg hover:shadow-sm transition-shadow">
        <Icon className="h-8 w-8 text-gray-400 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 truncate">{file.originalFilename}</p>
          <p className="text-xs text-gray-500">
            {formatFileSize(file.fileSize)} · {formatDate(file.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <LockClosedIcon className="h-4 w-4 text-green-600" title="Encrypted" />
        </div>
        <div className="flex items-center gap-1">
          {isPreviewable(file.mimeType) && (
            <button
              onClick={() => onPreview(file)}
              className="p-1.5 text-gray-400 hover:text-indigo-600 rounded-md hover:bg-gray-100"
              title="Preview"
              aria-label={`Preview ${file.originalFilename}`}
            >
              <EyeIcon className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={() => onDownload(file)}
            className="p-1.5 text-gray-400 hover:text-indigo-600 rounded-md hover:bg-gray-100"
            title="Download"
            aria-label={`Download ${file.originalFilename}`}
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
          </button>
          <button
            onClick={() => onRename(file)}
            className="p-1.5 text-gray-400 hover:text-indigo-600 rounded-md hover:bg-gray-100"
            title="Rename"
            aria-label={`Rename ${file.originalFilename}`}
          >
            <PencilIcon className="h-4 w-4" />
          </button>
          <button
            onClick={() => onDelete(file)}
            className="p-1.5 text-gray-400 hover:text-red-600 rounded-md hover:bg-gray-100"
            title="Delete"
            aria-label={`Delete ${file.originalFilename}`}
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  // Grid view
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow flex flex-col">
      <div className="flex items-start justify-between mb-3">
        <Icon className="h-10 w-10 text-gray-400" />
        <LockClosedIcon className="h-4 w-4 text-green-600" title="Encrypted" />
      </div>
      <p className="text-sm font-medium text-gray-900 truncate mb-1" title={file.originalFilename}>
        {file.originalFilename}
      </p>
      <p className="text-xs text-gray-500 mb-3">
        {formatFileSize(file.fileSize)} · {formatDate(file.createdAt)}
      </p>
      <div className="flex items-center gap-1 mt-auto pt-2 border-t border-gray-100">
        {isPreviewable(file.mimeType) && (
          <button
            onClick={() => onPreview(file)}
            className="p-1.5 text-gray-400 hover:text-indigo-600 rounded-md hover:bg-gray-100"
            title="Preview"
            aria-label={`Preview ${file.originalFilename}`}
          >
            <EyeIcon className="h-4 w-4" />
          </button>
        )}
        <button
          onClick={() => onDownload(file)}
          className="p-1.5 text-gray-400 hover:text-indigo-600 rounded-md hover:bg-gray-100"
          title="Download"
          aria-label={`Download ${file.originalFilename}`}
        >
          <ArrowDownTrayIcon className="h-4 w-4" />
        </button>
        <button
          onClick={() => onRename(file)}
          className="p-1.5 text-gray-400 hover:text-indigo-600 rounded-md hover:bg-gray-100"
          title="Rename"
          aria-label={`Rename ${file.originalFilename}`}
        >
          <PencilIcon className="h-4 w-4" />
        </button>
        <button
          onClick={() => onDelete(file)}
          className="p-1.5 text-gray-400 hover:text-red-600 rounded-md hover:bg-gray-100"
          title="Delete"
          aria-label={`Delete ${file.originalFilename}`}
        >
          <TrashIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
