import { useUserProfile } from '../hooks/useAuth';
import { useRecentFiles } from '../hooks/useFiles';
import { formatFileSize, formatDate } from '../utils/format';

const STORAGE_MAX_BYTES = 1024 * 1024 * 1024; // 1 GB reference max

function StorageChart({ used, max }: { used: number; max: number }) {
  const percentage = Math.min((used / max) * 100, 100);
  const getBarColor = () => {
    if (percentage >= 90) return 'bg-red-500';
    if (percentage >= 70) return 'bg-yellow-500';
    return 'bg-indigo-500';
  };

  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm text-gray-600 dark:text-gray-300">
        <span>{formatFileSize(used)} used</span>
        <span>{formatFileSize(max)} total</span>
      </div>
      <div className="w-full h-4 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${getBarColor()}`}
          style={{ width: `${percentage}%` }}
          role="progressbar"
          aria-valuenow={percentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Storage usage: ${percentage.toFixed(1)}%`}
        />
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400 text-right">{percentage.toFixed(1)}% used</p>
    </div>
  );
}

function LockIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      className={className || 'w-4 h-4'}
      aria-label="Encrypted"
    >
      <path
        fillRule="evenodd"
        d="M10 1a4.5 4.5 0 00-4.5 4.5V9H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-.5V5.5A4.5 4.5 0 0010 1zm3 8V5.5a3 3 0 10-6 0V9h6z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function StatCard({ title, value, icon }: { title: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 flex items-center gap-4">
      <div className="flex-shrink-0 w-12 h-12 bg-indigo-100 dark:bg-indigo-900 text-indigo-600 dark:text-indigo-400 rounded-lg flex items-center justify-center">
        {icon}
      </div>
      <div>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{title}</p>
        <p className="text-2xl font-bold text-gray-900 dark:text-white">{value}</p>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { profile, isLoading: profileLoading, error: profileError } = useUserProfile();
  const { files: recentFiles, total: totalFiles, isLoading: filesLoading, error: filesError } = useRecentFiles();

  const isLoading = profileLoading || filesLoading;
  const error = profileError || filesError;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-600 dark:text-gray-300">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-8 text-center max-w-md">
          <p className="text-red-600 font-medium">Error loading dashboard</p>
          <p className="text-gray-500 dark:text-gray-400 mt-2 text-sm">{error}</p>
        </div>
      </div>
    );
  }

  const storageUsed = profile?.storageUsed ?? 0;

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Dashboard</h1>
          <p className="mt-1 text-gray-500 dark:text-gray-400">
            Welcome back, {profile?.name ?? 'User'}
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <StatCard
            title="Total Files"
            value={String(totalFiles)}
            icon={
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-6 h-6">
                <path d="M3.75 3A1.75 1.75 0 002 4.75v3.26a3.235 3.235 0 011.75-.51h12.5c.644 0 1.245.188 1.75.51V6.75A1.75 1.75 0 0016.25 5h-4.836a.25.25 0 01-.177-.073L9.823 3.513A1.75 1.75 0 008.586 3H3.75zM3.75 9A1.75 1.75 0 002 10.75v4.5c0 .966.784 1.75 1.75 1.75h12.5A1.75 1.75 0 0018 15.25v-4.5A1.75 1.75 0 0016.25 9H3.75z" />
              </svg>
            }
          />
          <StatCard
            title="Storage Used"
            value={formatFileSize(storageUsed)}
            icon={
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-6 h-6">
                <path fillRule="evenodd" d="M2 4.25A2.25 2.25 0 014.25 2h11.5A2.25 2.25 0 0118 4.25v8.5A2.25 2.25 0 0115.75 15h-3.105a3.501 3.501 0 001.1 1.677A.75.75 0 0113.26 18H6.74a.75.75 0 01-.484-1.323A3.501 3.501 0 007.355 15H4.25A2.25 2.25 0 012 12.75v-8.5zm1.5 0a.75.75 0 01.75-.75h11.5a.75.75 0 01.75.75v7.5a.75.75 0 01-.75.75H4.25a.75.75 0 01-.75-.75v-7.5z" clipRule="evenodd" />
              </svg>
            }
          />
          <StatCard
            title="Encrypted"
            value={`${totalFiles} files`}
            icon={<LockIcon className="w-6 h-6" />}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Storage Chart */}
          <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Storage Usage</h2>
            <StorageChart used={storageUsed} max={STORAGE_MAX_BYTES} />
          </div>

          {/* User Info */}
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Account Info</h2>
            <div className="space-y-3">
              <div>
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Name</p>
                <p className="text-sm text-gray-900 dark:text-white">{profile?.name ?? '-'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Email</p>
                <p className="text-sm text-gray-900 dark:text-white">{profile?.email ?? '-'}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Member Since</p>
                <p className="text-sm text-gray-900 dark:text-white">
                  {profile?.createdAt ? formatDate(profile.createdAt) : '-'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Files */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Recent Files</h2>
          {recentFiles.length === 0 ? (
            <p className="text-gray-500 dark:text-gray-400 text-sm">No files uploaded yet. Start by uploading your first file.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700">
                    <th className="text-left py-3 px-2 font-medium text-gray-500 dark:text-gray-400">Filename</th>
                    <th className="text-left py-3 px-2 font-medium text-gray-500 dark:text-gray-400">Size</th>
                    <th className="text-left py-3 px-2 font-medium text-gray-500 dark:text-gray-400">Uploaded</th>
                    <th className="text-left py-3 px-2 font-medium text-gray-500 dark:text-gray-400">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentFiles.map((file) => (
                    <tr key={file.id} className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700">
                      <td className="py-3 px-2 text-gray-900 dark:text-white font-medium truncate max-w-[200px]">
                        {file.originalFilename}
                      </td>
                      <td className="py-3 px-2 text-gray-600 dark:text-gray-300">
                        {formatFileSize(file.fileSize)}
                      </td>
                      <td className="py-3 px-2 text-gray-600 dark:text-gray-300">
                        {formatDate(file.createdAt)}
                      </td>
                      <td className="py-3 px-2">
                        <span className="inline-flex items-center gap-1 text-green-700 bg-green-100 dark:text-green-400 dark:bg-green-900/30 px-2 py-0.5 rounded-full text-xs font-medium">
                          <LockIcon className="w-3 h-3" />
                          Encrypted
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
