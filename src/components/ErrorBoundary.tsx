import React from "react";

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Unexpected error" };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-white dark:bg-slate-950 flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-[#d93025]/30 bg-[#d93025]/5 dark:bg-[#d93025]/10 rounded-2xl p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-[#d93025] mb-3">
              Something went wrong
            </h2>
            <p className="text-base text-slate-700 dark:text-slate-300 mb-6">
              Please reload the page and try again. Your family data remains safe.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[52px] rounded-2xl bg-[#1a73e8] text-white text-base font-semibold hover:bg-[#1557b0] transition-colors"
            >
              Reload ScamShield
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
