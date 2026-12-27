import { useState } from 'react';
import { Check, Copy, Download, Trash2, X } from 'lucide-react';
import {
  buildPythonSnippet,
  type HistoryEntry,
  type PasswordOptions,
} from '../utils/password';

interface SecondaryDrawerProps {
  mode: 'history' | 'python';
  history: HistoryEntry[];
  options: PasswordOptions;
  onClose: () => void;
  onCopyText: (text: string) => void;
  onClearHistory: () => void;
  onDownloadPython: (code: string) => void;
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function SecondaryDrawer({
  mode,
  history,
  options,
  onClose,
  onCopyText,
  onClearHistory,
  onDownloadPython,
}: SecondaryDrawerProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const pythonCode = buildPythonSnippet(options);

  const handleCopy = (id: string, value: string) => {
    onCopyText(value);
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 1500);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[68px] z-30 flex justify-center px-3 sm:px-5">
      <section
        aria-label={mode === 'history' ? 'Generated password history' : 'Python 3 generator code'}
        className="pointer-events-auto w-full max-w-[780px] overflow-hidden rounded-2xl border border-slate-900/12 bg-white/97 shadow-[0_20px_54px_-12px_rgba(15,23,42,0.26)] dark:border-white/12 dark:bg-[#121721]/97 dark:shadow-[0_24px_60px_-14px_rgba(0,0,0,0.72)]"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-900/8 px-5 py-3.5 dark:border-white/8">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-slate-100">
              {mode === 'history' ? 'Recent passwords' : 'Python 3 source'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {mode === 'history'
                ? 'Stored locally in this browser only · Never leaves your device'
                : `Synced with your current settings · ${options.length} characters using secrets`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {mode === 'history' && history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-900/10 bg-white px-3 py-1 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-white/10 dark:bg-[#1a212f] dark:text-rose-400 dark:hover:bg-rose-950/40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}

            {mode === 'python' && (
              <>
                <button
                  type="button"
                  onClick={() => handleCopy('python', pythonCode)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-900/10 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-200 dark:border-white/10 dark:bg-[#1b2230] dark:text-slate-100 dark:hover:bg-[#252e41] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedId === 'python' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy code</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadPython(pythonCode)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-[#deb05d] dark:text-[#11151d] dark:hover:bg-[#e9bf72] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download .py</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close panel"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-[#1c2433] dark:hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="max-h-[42vh] overflow-y-auto cipher-scroll p-4 sm:p-5">
          {mode === 'history' ? (
            history.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No passwords generated yet. Press Generate or click the 3D crank.
              </p>
            ) : (
              <ul className="divide-y divide-slate-900/6 dark:divide-white/6">
                {history.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-sm font-medium text-slate-900 tabular-nums dark:text-slate-100">
                        {entry.password}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {entry.level}
                        <span aria-hidden="true"> · </span>
                        {entry.length} chars
                        <span aria-hidden="true"> · </span>
                        {entry.entropyBits} bits
                        <span aria-hidden="true"> · </span>
                        {formatTime(entry.timestamp)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(entry.id, entry.password)}
                      aria-label={`Copy password ${entry.password}`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-900/10 bg-white text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:border-white/10 dark:bg-[#1a2130] dark:text-slate-300 dark:hover:bg-[#242e42] dark:hover:text-white cursor-pointer"
                    >
                      {copiedId === entry.id ? (
                        <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <pre className="overflow-x-auto cipher-scroll rounded-xl border border-slate-900/8 bg-slate-50 p-4 font-mono text-[13px] leading-relaxed text-slate-800 dark:border-white/8 dark:bg-[#0c1017] dark:text-slate-200">
              <code>{pythonCode}</code>
            </pre>
          )}
        </div>
      </section>
    </div>
  );
}
