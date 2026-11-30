'use client';

import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    // Log error info without sensitive data
    console.error('[ErrorBoundary] Caught error:', error.message, errorInfo.componentStack?.slice(0, 200));
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div
          role="alert"
          className="flex min-h-screen flex-col items-center justify-center gap-6 bg-gradient-to-br from-slate-900 to-slate-800 p-8 text-center"
        >
          <div className="text-6xl" aria-hidden="true">⚠️</div>
          <div className="max-w-md">
            <h1 className="text-2xl font-bold text-white mb-2">काहीतरी चुकले</h1>
            <p className="text-slate-300 mb-1">Something went wrong. Please refresh the page.</p>
            <p className="text-slate-400 text-sm">कुछ गलत हो गया। कृपया पेज रीफ्रेश करें।</p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[56px] rounded-xl bg-emerald-600 px-8 py-3 text-lg font-bold text-white hover:bg-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-400 transition-colors"
          >
            🔄 Refresh / पुन्हा लोड करा
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
