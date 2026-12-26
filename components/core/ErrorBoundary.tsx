import { Component, ErrorInfo, ReactNode } from 'react';
import { createLogger } from '../../lib/logger';

interface Props {
  children: ReactNode;
  /** Keep a failed application inside its window until the user chooses to retry. */
  windowTitle?: string;
}

interface State {
  hasError: boolean;
}

const log = createLogger();

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, errorInfo: ErrorInfo) {
    log.error('ErrorBoundary caught an error', { error, errorInfo });
  }

  componentDidUpdate(prevProps: Props) {
    // Desktop focus and geometry changes recreate children. Wait for an
    // explicit retry there to avoid repeatedly mounting a crashing app.
    if (!this.props.windowTitle && this.state.hasError && prevProps.children !== this.props.children) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.props.windowTitle) {
        return (
          <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 overflow-auto bg-gray-900 p-5 text-center text-gray-100">
            <h2 className="text-lg font-semibold">Unable to load {this.props.windowTitle}</h2>
            <p className="text-sm text-gray-300">You can reopen this app here. Your other windows are still available.</p>
            <button type="button" className="rounded bg-blue-700 px-4 py-2 text-white hover:bg-blue-600 focus-visible:ring-2" onClick={() => this.setState({ hasError: false })}>
              Try again
            </button>
          </div>
        );
      }
      return (
        <div role="alert" className="p-4 text-center">
          <h1 className="text-xl font-bold">Something went wrong.</h1>
          <p>Please refresh the page or try again.</p>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
