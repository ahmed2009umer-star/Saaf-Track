import {Component, type ErrorInfo, type ReactNode} from 'react';
import {AlertCircle, RefreshCw} from 'lucide-react';
import {Button} from './ui/Button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error): State {
    let display = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(display) as {error?: string; operationType?: string; path?: string};
      if (parsed.error && parsed.operationType) {
        display = `Database ${parsed.operationType} denied on ${parsed.path ?? 'resource'}: ${parsed.error}`;
      }
    } catch {
      /* Plain error message */
    }
    return {hasError: true, message: display};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SaafTrack ErrorBoundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F7F6] p-6">
          <div className="max-w-md w-full bg-[#FFFFFF] border border-[#DDE6E5] rounded-xl p-6 text-center space-y-4">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDECEB] text-[#A9322E]">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-[16px] font-semibold text-[#17242B]">Something went wrong</h1>
              <p className="mt-1.5 text-[13px] text-[#68777D] break-words">{this.state.message}</p>
            </div>
            <Button
              variant="primary"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => window.location.reload()}
            >
              Reload Application
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
