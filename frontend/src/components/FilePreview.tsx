import { useEffect, useState } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import fileService, { type FileMetadata } from '../services/file.service';

interface FilePreviewProps {
  file: FileMetadata;
  onClose: () => void;
}

export default function FilePreview({ file, onClose }: FilePreviewProps) {
  const [content, setContent] = useState<string | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let revoked = false;

    async function loadPreview() {
      setLoading(true);
      setError(null);
      try {
        const blob = await fileService.downloadFile(file.id);

        if (file.mimeType === 'text/plain') {
          const text = await blob.text();
          setContent(text);
        } else {
          const url = URL.createObjectURL(blob);
          setObjectUrl(url);
        }
      } catch {
        setError('Failed to load preview');
      } finally {
        if (!revoked) setLoading(false);
      }
    }

    loadPreview();

    return () => {
      revoked = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file.id, file.mimeType]);

  function renderPreviewContent() {
    if (loading) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
        </div>
      );
    }

    if (error) {
      return (
        <div className="flex items-center justify-center h-64 text-red-500">
          <p>{error}</p>
        </div>
      );
    }

    if (file.mimeType === 'text/plain' && content !== null) {
      return (
        <pre className="whitespace-pre-wrap break-words text-sm text-gray-700 bg-gray-50 p-4 rounded-lg overflow-auto max-h-[60vh] font-mono">
          {content}
        </pre>
      );
    }

    if (file.mimeType === 'application/pdf' && objectUrl) {
      return (
        <iframe
          src={objectUrl}
          className="w-full h-[60vh] rounded-lg border border-gray-200"
          title={`Preview of ${file.originalFilename}`}
        />
      );
    }

    if (file.mimeType.startsWith('image/') && objectUrl) {
      return (
        <div className="flex items-center justify-center">
          <img
            src={objectUrl}
            alt={file.originalFilename}
            className="max-w-full max-h-[60vh] object-contain rounded-lg"
          />
        </div>
      );
    }

    return (
      <div className="flex items-center justify-center h-64 text-gray-500">
        <p>Preview not available for this file type</p>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of ${file.originalFilename}`}
    >
      <div
        className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900 truncate">{file.originalFilename}</h2>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 rounded-md hover:bg-gray-100"
            aria-label="Close preview"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
        <div className="p-6 overflow-auto flex-1">{renderPreviewContent()}</div>
      </div>
    </div>
  );
}
