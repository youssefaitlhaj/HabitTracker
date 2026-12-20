import { Component, type ReactNode } from 'react';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';

/** Shown instead of a blank page when the app can't start or a screen crashes; the installed app has no reload button of its own. */
export function CrashScreen({ error }: { error: unknown }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-4 py-10">
      <Banner kind="error" title="Ledger couldn’t load">
        {error instanceof Error ? error.message : 'Something went wrong.'} Check your connection, then reload.
      </Banner>
      <Button className="self-start" icon="restore" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </div>
  );
}

/** Catches errors thrown while rendering, which would otherwise leave the page blank. */
export class CrashBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown) {
    console.error('[Ledger] Crashed:', error);
  }

  render() {
    return this.state.error ? <CrashScreen error={this.state.error} /> : this.props.children;
  }
}
