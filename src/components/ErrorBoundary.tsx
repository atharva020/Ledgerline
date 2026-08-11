import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Last-resort crash screen. State lives in localStorage, so a render crash
 * never loses data — this screen says so and offers a reload.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Ledgerline crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }
    return (
      <div className="app">
        <header className="topbar">
          <a className="wordmark" href="/promo.html" title="About Ledgerline">
            Ledgerline<span>your statements, your machine</span>
          </a>
        </header>
        <main className="content">
          <h1 className="panel-title">Something went wrong</h1>
          <div className="card">
            <h2>The page hit an unexpected error</h2>
            <p>
              Your data is safe — everything Ledgerline stores lives in this browser and was not
              affected. Reloading usually clears this up.
            </p>
            <p className="muted small">
              Technical detail: <code>{this.state.error.message}</code>
            </p>
            <div className="field-row">
              <button className="btn" onClick={() => window.location.reload()}>
                Reload Ledgerline
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }
}
