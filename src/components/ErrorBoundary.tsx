import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'An unexpected interruption occurred in the exhibition service.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed?.error) {
        readable = `Exhibition archive notice (${parsed.operationType ?? 'sync'}): ${parsed.error}`;
      }
    } catch {
      if (error.message) readable = error.message;
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#020414] text-[#EDF2FC] flex items-center justify-center p-8">
          <div className="max-w-lg w-full border border-white/15 bg-[#040822] p-8 space-y-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#B8C9C0]">
              Fondation Nocturne · System Notice
            </p>
            <h1 className="font-serif text-3xl text-[#EDF2FC]">
              Exhibition Session Interrupted
            </h1>
            <p className="text-sm text-[#8E9BB5] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#2D4BFF] text-[#EDF2FC] text-xs font-medium uppercase tracking-[0.16em]"
            >
              Reload Exhibition
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
