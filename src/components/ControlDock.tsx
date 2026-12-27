import type { CSSProperties } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  classifyChar,
  PRESETS,
  type PasswordOptions,
  type PasswordStrength,
} from '../utils/password';

interface ControlDockProps {
  displayPassword: string;
  options: PasswordOptions;
  strength: PasswordStrength;
  copied: boolean;
  isSpinning: boolean;
  copyPulseKey: number;
  popKey: number;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  collapsed: boolean;
  activePreset: string | null;
  onToggleCollapse: () => void;
  onGenerate: () => void;
  onCopy: () => void;
  onLengthChange: (len: number) => void;
  onToggleOption: (key: keyof Omit<PasswordOptions, 'length'>) => void;
  onSelectPreset: (presetKey: keyof typeof PRESETS) => void;
  onToggleSound: () => void;
  onToggleHaptics: () => void;
  onResetCamera: () => void;
}

function charColorClass(ch: string): string {
  const cls = classifyChar(ch);
  switch (cls) {
    case 'upper':
      return 'text-amber-700 dark:text-amber-300';
    case 'digit':
      return 'text-teal-700 dark:text-teal-300';
    case 'symbol':
      return 'text-rose-700 dark:text-rose-300';
    default:
      return 'text-slate-900 dark:text-slate-100';
  }
}

function strengthSegmentClass(score: 1 | 2 | 3 | 4, segmentIndex: number): string {
  if (segmentIndex >= score) {
    return 'bg-slate-200 dark:bg-slate-800';
  }
  switch (score) {
    case 1:
      return 'bg-rose-600 dark:bg-rose-500';
    case 2:
      return 'bg-amber-600 dark:bg-amber-500';
    case 3:
      return 'bg-teal-600 dark:bg-teal-500';
    case 4:
      return 'bg-emerald-600 dark:bg-emerald-400';
  }
}

function strengthTextClass(score: 1 | 2 | 3 | 4): string {
  switch (score) {
    case 1:
      return 'text-rose-700 dark:text-rose-400';
    case 2:
      return 'text-amber-700 dark:text-amber-400';
    case 3:
      return 'text-teal-700 dark:text-teal-400';
    case 4:
      return 'text-emerald-700 dark:text-emerald-400';
  }
}

const COMPLEXITY_TOGGLES: {
  key: keyof Omit<PasswordOptions, 'length'>;
  label: string;
  hint: string;
}[] = [
  { key: 'uppercase', label: 'ABC', hint: 'Uppercase letters (A–Z)' },
  { key: 'lowercase', label: 'abc', hint: 'Lowercase letters (a–z)' },
  { key: 'digits', label: '123', hint: 'Numbers (0–9)' },
  { key: 'symbols', label: '!@#', hint: 'Symbols (!@#$…)' },
  { key: 'excludeAmbiguous', label: 'Clear', hint: 'Exclude ambiguous characters (0, O, 1, l, I)' },
];

export function ControlDock({
  displayPassword,
  options,
  strength,
  copied,
  isSpinning,
  copyPulseKey,
  popKey,
  soundEnabled,
  hapticsEnabled,
  collapsed,
  activePreset,
  onToggleCollapse,
  onGenerate,
  onCopy,
  onLengthChange,
  onToggleOption,
  onSelectPreset,
  onToggleSound,
  onToggleHaptics,
  onResetCamera,
}: ControlDockProps) {
  const sliderPct = ((options.length - 4) / (32 - 4)) * 100;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center px-3 sm:bottom-5 sm:px-5">
      {/* Collapse / Expand toggle handle attached cleanly to top edge */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Show controls' : 'Hide controls'}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-slate-900/12 bg-white/95 px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:border-white/12 dark:bg-[#131822]/95 dark:text-slate-300 dark:hover:bg-[#1a212e] dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Show controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Hide controls</span>
          </>
        )}
      </button>

      {/* Main Dock Container — no backdrop-filter over WebGL */}
      <div
        className={`pointer-events-auto w-full max-w-[920px] transition-all duration-250 ease-out ${
          collapsed
            ? 'pointer-events-none translate-y-6 scale-[0.98] opacity-0 max-h-0 overflow-hidden'
            : 'translate-y-0 scale-100 opacity-100'
        }`}
      >
        <section
          aria-label="Password generator controls"
          className="overflow-hidden rounded-2xl border border-slate-900/10 bg-white/96 shadow-[0_18px_48px_-14px_rgba(15,23,42,0.22)] dark:border-white/10 dark:bg-[#121721]/96 dark:shadow-[0_22px_56px_-14px_rgba(0,0,0,0.68)]"
        >
          {/* Row 1: Primary Password Readout + Copy & Generate */}
          <div className="relative flex flex-col gap-3 border-b border-slate-900/8 p-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5 sm:py-4 dark:border-white/8">
            {/* Optical copy sweep overlay inside readout */}
            {copyPulseKey > 0 && (
              <div
                key={copyPulseKey}
                aria-hidden="true"
                className="animate-copy-sweep pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-amber-400/20 to-transparent dark:via-amber-300/18"
              />
            )}

            <div className="relative min-w-0 flex-1">
              <div
                className="flex min-h-[44px] items-center overflow-x-auto cipher-scroll select-all font-mono text-[18px] font-semibold tracking-[0.06em] tabular-nums sm:text-[21px]"
                aria-live="polite"
                aria-label={`Generated password: ${displayPassword}`}
              >
                {displayPassword.split('').map((ch, idx) => (
                  <span
                    key={`${idx}-${popKey}`}
                    className={`inline-block shrink-0 transition-colors duration-150 ${charColorClass(ch)} ${
                      isSpinning ? 'opacity-80' : 'opacity-100'
                    }`}
                  >
                    {ch}
                  </span>
                ))}
              </div>

              {/* Clean unboxed inline metadata with · separators */}
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <div className="inline-flex items-center gap-1" aria-hidden="true">
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className={`h-1 w-4 rounded-full transition-colors duration-200 ${strengthSegmentClass(
                        strength.score,
                        i,
                      )}`}
                    />
                  ))}
                </div>
                <span className={`font-semibold ${strengthTextClass(strength.score)}`}>
                  {strength.level}
                </span>
                <span aria-hidden="true">·</span>
                <span>{options.length} chars</span>
                <span aria-hidden="true">·</span>
                <span>{strength.entropyBits} bits</span>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <span className="hidden sm:inline">Crack: {strength.crackTimeLabel}</span>
              </div>
            </div>

            {/* Primary Actions */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onCopy}
                className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 sm:flex-initial whitespace-nowrap shrink-0 cursor-pointer ${
                  copied
                    ? 'border-emerald-600/30 bg-emerald-600 text-white dark:border-emerald-400/30 dark:bg-emerald-500 dark:text-slate-950'
                    : 'border-slate-900/12 bg-slate-100 text-slate-900 hover:bg-slate-200 dark:border-white/12 dark:bg-[#1c2331] dark:text-slate-100 dark:hover:bg-[#242d3e]'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onGenerate}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition-all duration-150 hover:bg-slate-800 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:bg-[#deb05d] dark:text-[#11151d] dark:hover:bg-[#e9bf72] sm:flex-initial whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 transition-transform duration-500 ${
                    isSpinning ? 'rotate-180' : 'rotate-0'
                  }`}
                  aria-hidden="true"
                />
                <span>Generate</span>
              </button>
            </div>
          </div>

          {/* Row 2: Length Slider, Complexity Toggles, Presets, & Utility Controls */}
          <div className="flex flex-col gap-3 p-4 sm:px-5 sm:py-3.5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-5">
              {/* Length Slider */}
              <div className="flex min-w-0 items-center gap-3 lg:w-[240px] lg:shrink-0">
                <label
                  htmlFor="length-slider"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0"
                >
                  Length
                </label>
                <input
                  id="length-slider"
                  type="range"
                  min={4}
                  max={32}
                  step={1}
                  value={options.length}
                  onChange={(e) => onLengthChange(Number(e.target.value))}
                  style={{ '--slider-progress': `${sliderPct}%` } as CSSProperties}
                  className="cipher-slider w-full"
                />
                <span className="w-7 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                  {options.length}
                </span>
              </div>

              {/* Complexity Segmented Toggles */}
              <div
                role="group"
                aria-label="Character complexity"
                className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/90 p-1 dark:bg-[#0c1018]/90"
              >
                {COMPLEXITY_TOGGLES.map((item) => {
                  const active = options[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      title={item.hint}
                      aria-pressed={active}
                      onClick={() => onToggleOption(item.key)}
                      className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white text-slate-950 shadow-xs dark:bg-[#232b3a] dark:text-amber-200'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* Utility Toggles (Sound, Haptics, Reset View) */}
              <div className="flex items-center justify-between gap-2 lg:justify-end">
                <div className="flex items-center gap-1 lg:hidden">
                  {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => onSelectPreset(k)}
                      className={`rounded-lg px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activePreset === k
                          ? 'bg-amber-600/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {PRESETS[k].label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={onToggleSound}
                    aria-pressed={soundEnabled}
                    aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                    title={soundEnabled ? 'Sound on' : 'Sound muted'}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-pointer ${
                      soundEnabled
                        ? 'border-slate-900/10 bg-white text-slate-800 hover:bg-slate-50 dark:border-white/10 dark:bg-[#1b2230] dark:text-slate-100 dark:hover:bg-[#232c3d]'
                        : 'border-transparent text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-[#1b2230] dark:hover:text-slate-300'
                    }`}
                  >
                    {soundEnabled ? (
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <VolumeX className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onToggleHaptics}
                    aria-pressed={hapticsEnabled}
                    aria-label={hapticsEnabled ? 'Disable haptic feedback' : 'Enable haptic feedback'}
                    title={hapticsEnabled ? 'Haptics on' : 'Haptics off'}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-pointer ${
                      hapticsEnabled
                        ? 'border-slate-900/10 bg-white text-slate-800 hover:bg-slate-50 dark:border-white/10 dark:bg-[#1b2230] dark:text-slate-100 dark:hover:bg-[#232c3d]'
                        : 'border-transparent text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-[#1b2230] dark:hover:text-slate-300'
                    }`}
                  >
                    <Smartphone className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={onResetCamera}
                    aria-label="Reset 3D camera view"
                    title="Reset camera view"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-900/10 bg-white text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:border-white/10 dark:bg-[#1b2230] dark:text-slate-300 dark:hover:bg-[#232c3d] dark:hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Subtle Desktop Preset Bar + Interactive Legend */}
            <div className="hidden items-center justify-between border-t border-slate-900/6 pt-2.5 text-xs text-slate-500 lg:flex dark:border-white/6 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="mr-1 text-slate-400 dark:text-slate-500">Presets:</span>
                {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => onSelectPreset(k)}
                    className={`rounded-md px-2 py-0.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 whitespace-nowrap shrink-0 cursor-pointer ${
                      activePreset === k
                        ? 'bg-amber-600/12 text-amber-800 dark:bg-amber-400/16 dark:text-amber-200'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-[#1c2432] dark:hover:text-slate-100'
                    }`}
                  >
                    {PRESETS[k].label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500">
                <span>Click any 3D ring to re-roll</span>
                <span aria-hidden="true">·</span>
                <span>Drag to orbit</span>
                <span aria-hidden="true">·</span>
                <span>Space to generate</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
