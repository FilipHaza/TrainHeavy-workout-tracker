import { AlertTriangle, Download, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { db } from '../../data/db';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { buildBackupPayload } from '../../domain/backup';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  exporting: boolean;
  exportStatus: { text: string; isError: boolean } | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    exporting: false,
    exportStatus: null,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('TrainHeavy UI ErrorBoundary caught an error:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null, exportStatus: null });
    }
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleEmergencyExport = async () => {
    this.setState({ exporting: true, exportStatus: null });
    try {
      const [exercises, templates, workouts, bodyWeightEntries, settings] = await Promise.all([
        db.exercises.toArray(),
        db.templates.toArray(),
        db.workouts.toArray(),
        db.bodyWeightEntries.toArray(),
        settingsRepo.get(),
      ]);

      const payload = buildBackupPayload({
        exercises,
        templates,
        workouts,
        bodyWeightEntries,
        settings,
      });

      const dateTag = new Date().toISOString().slice(0, 10);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `trainheavy-emergency-backup-${dateTag}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      this.setState({ exportStatus: { text: 'Emergency JSON backup downloaded.', isError: false } });
    } catch (err) {
      this.setState({
        exportStatus: {
          text: err instanceof Error ? `Export failed: ${err.message}` : 'Emergency export failed.',
          isError: true,
        },
      });
    } finally {
      this.setState({ exporting: false });
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-[70dvh] items-center justify-center bg-[#09090B] px-4 py-8 text-[#F4F4F7]">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#EF4444]/30 bg-[#121217] p-5 shadow-xl">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EF4444]/15 text-[#F87171]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h1 className="text-balance text-base font-extrabold text-[#F4F4F7]">Something went wrong</h1>
              <p className="text-xs leading-relaxed text-[#8E8EA0]">
                TrainHeavy hit an unexpected error. Your workout data is still safely stored on this
                device. You can reload the app or download an emergency JSON backup below.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-4 text-sm font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reload App
            </button>
            <button
              type="button"
              disabled={this.state.exporting}
              onClick={() => void this.handleEmergencyExport()}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-[#1B1B24] px-4 text-xs font-semibold text-[#F4F4F7] hover:bg-[#23232F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {this.state.exporting ? 'Exporting…' : 'Emergency Export JSON'}
            </button>
          </div>

          {this.state.exportStatus && (
            <p
              aria-live="polite"
              className={`text-center text-xs font-medium ${
                this.state.exportStatus.isError ? 'text-[#F87171]' : 'text-[#34D399]'
              }`}
            >
              {this.state.exportStatus.text}
            </p>
          )}

          {this.state.error && (
            <details className="rounded-xl border border-white/[0.08] bg-[#09090B]/70 p-3 text-[11px] text-[#8E8EA0]">
              <summary className="cursor-pointer font-semibold text-[#C4C4D0]">
                Technical details
              </summary>
              <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words font-mono text-[10px] text-[#F87171]">
                {this.state.error.message}
              </pre>
            </details>
          )}
        </div>
      </div>
    );
  }
}
