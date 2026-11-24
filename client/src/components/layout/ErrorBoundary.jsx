import { Component } from "react";

// last safety net: a render error or a failed page download shows this instead of a blank screen
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="min-h-dvh grid place-items-center px-6 text-center">
        <div role="alert">
          <h1 className="text-2xl font-semibold tracking-tight">This page failed to load</h1>
          <p className="text-muted mt-2 max-w-sm mx-auto">Your data is safe. Check your connection, then reload the page.</p>
          <button className="btn btn-primary mt-6" onClick={() => window.location.reload()}>Reload page</button>
        </div>
      </main>
    );
  }
}
