import React from 'react';

type Props = {
  /** Shown in the message, e.g. "Image Generation". */
  name: string;
  /** Changing this clears a caught error, so leaving the broken workspace recovers on its own. */
  resetKey: string;
  /** Saves the open project now. Failures are reported by the caller. */
  onSaveProject?: () => Promise<unknown>;
  onGoHome?: () => void;
  children: React.ReactNode;
};

type State = { error: Error | null; savedNote: string | null; resetKey: string };

/**
 * One workspace failing to render must not take the sidebar, the header and the unsaved project with it.
 * The panel offers Try again, an emergency save and a way back to the Dashboard.
 */
export class WorkspaceErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null, savedNote: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.resetKey) return { error: null, savedNote: null, resetKey: props.resetKey };
    return null;
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[workspace] ${this.props.name} failed to render:`, error, info.componentStack);
  }

  private save = async () => {
    try {
      // A cancelled folder choice saves nothing and gives no error (audit F-0470).
      const saved = await this.props.onSaveProject?.();
      this.setState({ savedNote: saved ? 'Project saved.' : 'Not saved.' });
    } catch (error) {
      this.setState({ savedNote: `Could not save: ${error instanceof Error ? error.message : String(error)}` });
    }
  };

  render() {
    const { error, savedNote } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="pk-empty" role="alert">
        <p>{this.props.name} hit an error and was stopped. The rest of the app is still working.</p>
        <p className="text-xs">{error.message}</p>
        <div className="flex gap-2 justify-center">
          <button type="button" className="app-button" onClick={() => this.setState({ error: null, savedNote: null })}>
            Try again
          </button>
          {this.props.onSaveProject && (
            <button type="button" className="app-button" onClick={this.save}>
              Save project now
            </button>
          )}
          {this.props.onGoHome && (
            <button type="button" className="app-button" onClick={this.props.onGoHome}>
              Go to Dashboard
            </button>
          )}
        </div>
        {savedNote && <p className="text-xs" aria-live="polite">{savedNote}</p>}
      </div>
    );
  }
}

export default WorkspaceErrorBoundary;
