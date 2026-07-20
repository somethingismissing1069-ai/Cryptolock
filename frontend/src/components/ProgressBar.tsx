interface ProgressBarProps {
  filename: string;
  percent: number;
  status: 'uploading' | 'success' | 'error';
  errorMessage?: string;
}

export default function ProgressBar({ filename, percent, status, errorMessage }: ProgressBarProps) {
  const barColor =
    status === 'error'
      ? 'bg-red-500'
      : status === 'success'
        ? 'bg-green-500'
        : 'bg-blue-500';

  const statusLabel =
    status === 'error'
      ? 'Failed'
      : status === 'success'
        ? 'Complete'
        : `${percent}%`;

  return (
    <div className="w-full mb-3">
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm font-medium text-gray-700 truncate max-w-[70%]" title={filename}>
          {filename}
        </span>
        <span
          className={`text-sm font-medium ${
            status === 'error' ? 'text-red-600' : status === 'success' ? 'text-green-600' : 'text-blue-600'
          }`}
        >
          {statusLabel}
        </span>
      </div>
      <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${Math.min(percent, 100)}%` }}
        />
      </div>
      {status === 'error' && errorMessage && (
        <p className="text-xs text-red-500 mt-1">{errorMessage}</p>
      )}
    </div>
  );
}
