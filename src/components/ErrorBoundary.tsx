import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Erro inesperado ao renderizar a aplicação.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.operationType && parsed?.error) {
          friendly = `Permissão ou operação negada (${parsed.operationType} em ${parsed.path || 'coleção'}): ${parsed.error}`;
        }
      } catch {
        // Plain message
      }

      return (
        <div className="min-h-screen bg-[#09090B] text-white flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#121215] border border-[#26262C] rounded-xl p-8">
            <div className="flex items-center gap-3 text-[#FF5A1F] mb-4">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h1 className="text-lg font-semibold">Ocorreu uma falha de execução</h1>
            </div>
            <p className="text-sm text-[#A1A1AA] leading-relaxed mb-6 break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-sm rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Recarregar aplicação</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
