import { useEffect, useState } from 'react';
import {
  UsersIcon,
  DocumentIcon,
  CircleStackIcon,
  UserPlusIcon,
  DocumentPlusIcon,
} from '@heroicons/react/24/outline';
import adminService, { type SystemStatistics } from '../../services/admin.service';
import { formatFileSize } from '../../utils/format';

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-lg shadow p-6 flex items-center gap-4">
      <div className="flex-shrink-0 w-12 h-12 bg-indigo-100 text-indigo-600 rounded-lg flex items-center justify-center">
        {icon}
      </div>
      <div>
        <p className="text-sm font-medium text-gray-500">{title}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<SystemStatistics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchStats() {
      try {
        const data = await adminService.getStatistics();
        if (!cancelled) {
          setStats(data);
          setError(null);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const message =
            (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
            'Failed to load statistics';
          setError(message);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchStats();

    return () => {
      cancelled = true;
    };
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-600">Loading statistics...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="bg-white rounded-lg shadow p-8 text-center max-w-md">
          <p className="text-red-600 font-medium">Error loading dashboard</p>
          <p className="text-gray-500 mt-2 text-sm">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">System overview and statistics</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <StatCard
          title="Total Users"
          value={String(stats?.totalUsers ?? 0)}
          icon={<UsersIcon className="w-6 h-6" />}
        />
        <StatCard
          title="Total Files"
          value={String(stats?.totalFiles ?? 0)}
          icon={<DocumentIcon className="w-6 h-6" />}
        />
        <StatCard
          title="Total Storage"
          value={formatFileSize(stats?.totalStorageBytes ?? 0)}
          icon={<CircleStackIcon className="w-6 h-6" />}
        />
        <StatCard
          title="Users Last 30 Days"
          value={String(stats?.usersLast30Days ?? 0)}
          icon={<UserPlusIcon className="w-6 h-6" />}
        />
        <StatCard
          title="Files Last 30 Days"
          value={String(stats?.filesLast30Days ?? 0)}
          icon={<DocumentPlusIcon className="w-6 h-6" />}
        />
      </div>
    </div>
  );
}
