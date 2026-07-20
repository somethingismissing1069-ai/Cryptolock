import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import adminService, { type UserDetail } from '../../services/admin.service';

export default function AdminUserDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [user, setUser] = useState<UserDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    if (!id) return;
    const fetchUser = async () => {
      setIsLoading(true);
      try {
        const data = await adminService.getUserById(id);
        setUser(data);
      } catch {
        toast.error('Failed to load user details');
        navigate('/admin/users');
      } finally {
        setIsLoading(false);
      }
    };
    fetchUser();
  }, [id, navigate]);

  const handleToggleStatus = async () => {
    if (!user || !id) return;

    const newStatus = user.status === 'active' ? 'disabled' : 'active';

    if (newStatus === 'disabled') {
      const confirmed = window.confirm(
        `Are you sure you want to disable the account for "${user.name}" (${user.email})? They will be unable to log in until re-enabled.`
      );
      if (!confirmed) return;
    }

    setIsUpdating(true);
    try {
      await adminService.updateUserStatus(id, newStatus);
      setUser({ ...user, status: newStatus });
      toast.success(
        newStatus === 'disabled'
          ? 'User account has been disabled'
          : 'User account has been enabled'
      );
    } catch {
      toast.error('Failed to update user status');
    } finally {
      setIsUpdating(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatStorage = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    const value = bytes / Math.pow(1024, i);
    return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
  };

  if (isLoading) {
    return (
      <div className="p-6">
        <p className="text-sm text-gray-500">Loading user details...</p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="p-6">
      {/* Back button */}
      <button
        onClick={() => navigate('/admin/users')}
        className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900 mb-6 transition-colors"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Back to Users
      </button>

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{user.name}</h1>
          <p className="mt-1 text-sm text-gray-500">{user.email}</p>
        </div>
        <button
          onClick={handleToggleStatus}
          disabled={isUpdating}
          className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            user.status === 'active'
              ? 'bg-red-600 text-white hover:bg-red-700'
              : 'bg-green-600 text-white hover:bg-green-700'
          }`}
        >
          {isUpdating
            ? 'Updating...'
            : user.status === 'active'
              ? 'Disable Account'
              : 'Enable Account'}
        </button>
      </div>

      {/* User Details Card */}
      <div className="bg-white shadow rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-medium text-gray-900">User Details</h2>
        </div>
        <dl className="divide-y divide-gray-200">
          <div className="px-6 py-4 grid grid-cols-3 gap-4">
            <dt className="text-sm font-medium text-gray-500">Status</dt>
            <dd className="col-span-2">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  user.status === 'active'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-red-100 text-red-800'
                }`}
              >
                {user.status}
              </span>
            </dd>
          </div>
          <div className="px-6 py-4 grid grid-cols-3 gap-4">
            <dt className="text-sm font-medium text-gray-500">Name</dt>
            <dd className="col-span-2 text-sm text-gray-900">{user.name}</dd>
          </div>
          <div className="px-6 py-4 grid grid-cols-3 gap-4">
            <dt className="text-sm font-medium text-gray-500">Email</dt>
            <dd className="col-span-2 text-sm text-gray-900">{user.email}</dd>
          </div>
          <div className="px-6 py-4 grid grid-cols-3 gap-4">
            <dt className="text-sm font-medium text-gray-500">Files</dt>
            <dd className="col-span-2 text-sm text-gray-900">{user.fileCount}</dd>
          </div>
          <div className="px-6 py-4 grid grid-cols-3 gap-4">
            <dt className="text-sm font-medium text-gray-500">Storage Used</dt>
            <dd className="col-span-2 text-sm text-gray-900">{formatStorage(user.totalStorage)}</dd>
          </div>
          <div className="px-6 py-4 grid grid-cols-3 gap-4">
            <dt className="text-sm font-medium text-gray-500">Created At</dt>
            <dd className="col-span-2 text-sm text-gray-900">{formatDate(user.createdAt)}</dd>
          </div>
          <div className="px-6 py-4 grid grid-cols-3 gap-4">
            <dt className="text-sm font-medium text-gray-500">Updated At</dt>
            <dd className="col-span-2 text-sm text-gray-900">{formatDate(user.updatedAt)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
