import { Component, type ErrorInfo, type ReactNode } from "react";
import "./ErrorBoundary.css";

interface Props {
  /** What failed, in the user's words, such as "The event editor". */
  name: string;
  children: ReactNode;
  /** Leave this screen. Without it the whole app has to be reloaded. */
  onClose?: () => void;
}

/**
 * Keeps a fault in one screen from blanking the whole app. React unmounts
 * everything when an error is not caught, taking unsaved maps with it.
 */
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[ErrorBoundary] ${this.props.name}:`, error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { name, onClose } = this.props;
    return (
      <div className="error-boundary" role="alertdialog" aria-label={`${name} stopped working`}>
        <h2>{name} stopped working</h2>
        <p>
          {onClose
            ? "Unsaved changes on this screen are lost. Everything else in your project is still open."
            : "Reload to carry on. Work that was already saved is safe."}
        </p>
        <pre>{error.message}</pre>
        <button type="button" onClick={onClose ?? (() => window.location.reload())}>
          {onClose ? "Close this screen" : "Reload"}
        </button>
      </div>
    );
  }
}
