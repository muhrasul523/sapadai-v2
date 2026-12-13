import React from 'react';
import { RefreshCw } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Halaman sedang mengalami gangguan sementara.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('SAPADAI ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen flex items-center justify-center p-6"
          style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
        >
          <div className="surface-card max-w-md w-full p-6 text-center space-y-4">
            <div className="flex justify-center">
              <BrandMark size={48} />
            </div>
            <h1 className="text-lg font-extrabold">Tampilan Perlu Dimuat Ulang</h1>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Terjadi kendala sementara saat menampilkan halaman ini. Silakan tekan tombol di
              bawah untuk memuat ulang aplikasi dengan normal.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Muat Ulang Aplikasi</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
