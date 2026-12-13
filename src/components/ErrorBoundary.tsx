import React, { Component, ErrorInfo, ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Hitilafu ya ghafla imetokea.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Mwangaza ZNZ ErrorBoundary:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let friendlyText = 'Kuna hitilafu imetokea kwenye programu. Tafadhali jaribu upya.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyText = 'Ruhusa ya kufikia data imekataliwa. Hakikisha umeingia na akaunti yako.';
      }

      return (
        <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E2DA] p-6 text-center">
            <h1 className="text-xl font-semibold text-[#121417]">Samahani, kuna tatizo</h1>
            <p className="mt-2 text-sm text-[#5B6068] leading-relaxed">{friendlyText}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#121417] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#23272D]"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Anzisha Upya</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
