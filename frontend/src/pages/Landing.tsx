import { Link } from 'react-router-dom';
import { ShieldCheckIcon, LockClosedIcon, CloudArrowUpIcon } from '@heroicons/react/24/outline';

export default function Landing() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-indigo-950 to-gray-900">
      {/* Navigation */}
      <nav className="w-full px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LockClosedIcon className="h-8 w-8 text-indigo-400" />
            <span className="text-xl font-bold text-white">CryptoLock</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="px-4 py-2 text-sm font-medium text-gray-300 hover:text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors"
            >
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 sm:pt-24 lg:pt-32 pb-16">
        <div className="text-center">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight">
            Secure File Encryption
            <span className="block text-indigo-400 mt-2">Made Simple</span>
          </h1>
          <p className="mt-6 max-w-2xl mx-auto text-lg sm:text-xl text-gray-300">
            Upload, encrypt, and store your files with military-grade AES-256 encryption.
            Each file gets its own unique key — compromise of one never affects another.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/register"
              className="w-full sm:w-auto px-8 py-3 text-base font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-lg shadow-indigo-500/25 transition-all hover:shadow-indigo-500/40"
            >
              Start Encrypting Files
            </Link>
            <Link
              to="/login"
              className="w-full sm:w-auto px-8 py-3 text-base font-medium text-gray-300 border border-gray-600 hover:border-gray-400 rounded-lg transition-colors"
            >
              Sign In
            </Link>
          </div>
        </div>

        {/* Features */}
        <div className="mt-24 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          <div className="p-6 rounded-xl bg-white/5 border border-white/10">
            <ShieldCheckIcon className="h-10 w-10 text-indigo-400 mb-4" />
            <h3 className="text-lg font-semibold text-white">AES-256 Encryption</h3>
            <p className="mt-2 text-gray-400">
              Every file is encrypted with its own unique key using AES-256-GCM, the same standard used by governments.
            </p>
          </div>
          <div className="p-6 rounded-xl bg-white/5 border border-white/10">
            <LockClosedIcon className="h-10 w-10 text-indigo-400 mb-4" />
            <h3 className="text-lg font-semibold text-white">Per-File Keys</h3>
            <p className="mt-2 text-gray-400">
              Each file gets a unique encryption key and initialization vector. Compromising one file never affects others.
            </p>
          </div>
          <div className="p-6 rounded-xl bg-white/5 border border-white/10 sm:col-span-2 lg:col-span-1">
            <CloudArrowUpIcon className="h-10 w-10 text-indigo-400 mb-4" />
            <h3 className="text-lg font-semibold text-white">Simple Upload</h3>
            <p className="mt-2 text-gray-400">
              Drag and drop your files or browse to upload. Encryption happens automatically — no technical knowledge required.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full px-4 sm:px-6 lg:px-8 py-8 border-t border-white/10">
        <div className="max-w-7xl mx-auto text-center text-sm text-gray-500">
          &copy; {new Date().getFullYear()} CryptoLock. Secure file encryption and storage.
        </div>
      </footer>
    </div>
  );
}
