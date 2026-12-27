import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { ControlDock } from './components/ControlDock';
import {
  CryptexViewport,
  type CryptexViewportHandle,
} from './components/CryptexViewport';
import { SecondaryDrawer } from './components/SecondaryDrawer';
import { setHapticsEnabled, triggerHaptic } from './utils/haptics';
import {
  evaluateStrength,
  generatePassword,
  generateSingleChar,
  getCharacterPool,
  PRESETS,
  type HistoryEntry,
  type PasswordOptions,
} from './utils/password';
import { soundEngine } from './utils/soundEngine';

type ActiveTab = 'generator' | 'history' | 'python';

const STORAGE_THEME = 'cipher_theme_dark';
const STORAGE_HISTORY = 'cipher_history_v1';
const STORAGE_SOUND = 'cipher_sound_enabled';
const STORAGE_HAPTICS = 'cipher_haptics_enabled';

function loadBool(key: string, fallback: boolean): boolean {
  try {
    const val = localStorage.getItem(key);
    if (val === 'true') return true;
    if (val === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => loadBool(STORAGE_THEME, true));
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    loadBool(STORAGE_SOUND, true),
  );
  const [hapticsEnabled, setHapticsEnabledState] = useState<boolean>(() =>
    loadBool(STORAGE_HAPTICS, true),
  );
  const [options, setOptions] = useState<PasswordOptions>(() => ({
    ...PRESETS.balanced.options,
  }));
  const [password, setPassword] = useState<string>(() =>
    generatePassword(PRESETS.balanced.options),
  );
  const [displayPassword, setDisplayPassword] = useState<string>(password);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [activeTab, setActiveTab] = useState<ActiveTab>('generator');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyPulseKey, setCopyPulseKey] = useState(0);
  const [popKey, setPopKey] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);

  const viewportRef = useRef<CryptexViewportHandle | null>(null);
  const scrambleTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const spinDoneTimerRef = useRef<number | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const passwordRef = useRef(password);
  passwordRef.current = password;

  const strength = useMemo(() => evaluateStrength(options), [options]);
  const poolInfo = useMemo(() => getCharacterPool(options), [options]);

  const activePreset = useMemo(() => {
    const entries = Object.entries(PRESETS) as [
      keyof typeof PRESETS,
      (typeof PRESETS)[keyof typeof PRESETS],
    ][];
    for (const [k, v] of entries) {
      const o = v.options;
      if (
        o.length === options.length &&
        o.uppercase === options.uppercase &&
        o.lowercase === options.lowercase &&
        o.digits === options.digits &&
        o.symbols === options.symbols &&
        o.excludeAmbiguous === options.excludeAmbiguous
      ) {
        return k;
      }
    }
    return null;
  }, [options]);

  // Sync theme class on document root
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(STORAGE_THEME, String(isDark));
    } catch {
      // ignore
    }
  }, [isDark]);

  // Sync sound engine preference
  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
    try {
      localStorage.setItem(STORAGE_SOUND, String(soundEnabled));
    } catch {
      // ignore
    }
  }, [soundEnabled]);

  // Sync haptics preference
  useEffect(() => {
    setHapticsEnabled(hapticsEnabled);
    try {
      localStorage.setItem(STORAGE_HAPTICS, String(hapticsEnabled));
    } catch {
      // ignore
    }
  }, [hapticsEnabled]);

  // Persist history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (scrambleTimerRef.current) window.clearInterval(scrambleTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (spinDoneTimerRef.current) window.clearTimeout(spinDoneTimerRef.current);
    };
  }, []);

  const recordHistory = useCallback((pw: string, opts: PasswordOptions) => {
    const st = evaluateStrength(opts);
    const entry: HistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      password: pw,
      length: pw.length,
      entropyBits: st.entropyBits,
      level: st.level,
      timestamp: Date.now(),
    };
    setHistory((prev) => [entry, ...prev.filter((p) => p.password !== pw)].slice(0, 20));
  }, []);

  const runScrambleReveal = useCallback((finalPw: string, pool: string) => {
    if (scrambleTimerRef.current) {
      window.clearInterval(scrambleTimerRef.current);
    }
    if (spinDoneTimerRef.current) {
      window.clearTimeout(spinDoneTimerRef.current);
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplayPassword(finalPw);
      setIsSpinning(false);
      return;
    }

    setIsSpinning(true);
    let step = 0;
    const totalSteps = 14;
    const chars = finalPw.split('');
    const pLen = Math.max(1, pool.length);

    scrambleTimerRef.current = window.setInterval(() => {
      step += 1;
      const lockedCount = Math.floor((step / totalSteps) * chars.length);
      const frame = chars
        .map((ch, idx) =>
          idx < lockedCount
            ? ch
            : pool[Math.floor(Math.random() * pLen)] ?? ch,
        )
        .join('');
      setDisplayPassword(frame);

      if (step >= totalSteps) {
        if (scrambleTimerRef.current) {
          window.clearInterval(scrambleTimerRef.current);
          scrambleTimerRef.current = null;
        }
        setDisplayPassword(finalPw);
        setPopKey((k) => k + 1);
      }
    }, 34);

    spinDoneTimerRef.current = window.setTimeout(() => {
      setIsSpinning(false);
    }, 640);
  }, []);

  const generateWithOptions = useCallback(
    (nextOpts: PasswordOptions, playAudio: boolean) => {
      const nextPw = generatePassword(nextOpts);
      const { pool } = getCharacterPool(nextOpts);

      setPassword(nextPw);
      passwordRef.current = nextPw;
      viewportRef.current?.syncPassword(nextPw, pool, true);
      runScrambleReveal(nextPw, pool);
      recordHistory(nextPw, nextOpts);
      setCopied(false);

      if (playAudio) {
        soundEngine.playSpinStart();
        triggerHaptic('generate');
      }
    },
    [recordHistory, runScrambleReveal],
  );

  const handleGenerate = useCallback(() => {
    generateWithOptions(optionsRef.current, true);
  }, [generateWithOptions]);

  const copyString = useCallback(async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch {
      // Fallback already attempted; keep UI confirmation responsive
    }
  }, []);

  const handleCopyCurrent = useCallback(() => {
    void copyString(passwordRef.current);
    soundEngine.playCopySuccess();
    triggerHaptic('copy');
    viewportRef.current?.triggerCopyAnimation();
    setCopied(true);
    setCopyPulseKey((k) => k + 1);

    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
  }, [copyString]);

  const handleCopyAny = useCallback(
    (value: string) => {
      void copyString(value);
      soundEngine.playCopySuccess();
      triggerHaptic('copy');
      viewportRef.current?.triggerCopyAnimation();
    },
    [copyString],
  );

  const handleLengthChange = useCallback(
    (len: number) => {
      const clamped = Math.max(4, Math.min(32, len));
      const ratio = (clamped - 4) / (32 - 4);
      soundEngine.playSliderTick(ratio);
      triggerHaptic('tick');

      const nextOpts = { ...optionsRef.current, length: clamped };
      setOptions(nextOpts);
      const nextPw = generatePassword(nextOpts);
      const { pool } = getCharacterPool(nextOpts);
      setPassword(nextPw);
      passwordRef.current = nextPw;
      setDisplayPassword(nextPw);
      setCopied(false);
      viewportRef.current?.syncPassword(nextPw, pool, false);
    },
    [],
  );

  const handleToggleOption = useCallback(
    (key: keyof Omit<PasswordOptions, 'length'>) => {
      const curr = optionsRef.current;
      const nextValue = !curr[key];

      // Prevent turning off the last remaining character set
      if (key !== 'excludeAmbiguous' && !nextValue) {
        const remainingCount = (
          ['uppercase', 'lowercase', 'digits', 'symbols'] as const
        ).filter((k) => (k === key ? false : curr[k])).length;

        if (remainingCount === 0) {
          soundEngine.playBlocked();
          triggerHaptic('blocked');
          return;
        }
      }

      soundEngine.playToggle(nextValue);
      triggerHaptic(nextValue ? 'toggleOn' : 'toggleOff');

      const nextOpts = { ...curr, [key]: nextValue };
      setOptions(nextOpts);
      generateWithOptions(nextOpts, false);
    },
    [generateWithOptions],
  );

  const handleSelectPreset = useCallback(
    (presetKey: keyof typeof PRESETS) => {
      const nextOpts = { ...PRESETS[presetKey].options };
      soundEngine.playClick();
      triggerHaptic('generate');
      setOptions(nextOpts);
      generateWithOptions(nextOpts, true);
    },
    [generateWithOptions],
  );

  const handleRingClick = useCallback(
    (index: number) => {
      const currPw = passwordRef.current;
      if (index < 0 || index >= currPw.length) return;
      const currOpts = optionsRef.current;
      const nextChar = generateSingleChar(currOpts, currPw[index]);
      const nextPw =
        currPw.slice(0, index) + nextChar + currPw.slice(index + 1);
      const { pool } = getCharacterPool(currOpts);

      setPassword(nextPw);
      passwordRef.current = nextPw;
      setDisplayPassword(nextPw);
      setCopied(false);
      viewportRef.current?.updateSingleChar(index, nextChar, pool);
      soundEngine.playClick();
      triggerHaptic('tap');
    },
    [],
  );

  const handleRingLock = useCallback((index: number, total: number) => {
    // Only chime cleanly on a few evenly spaced rings for long passwords
    const stride = total > 20 ? 3 : total > 12 ? 2 : 1;
    if (index % stride === 0 || index === total - 1) {
      soundEngine.playTumblerDetent(index, total);
      triggerHaptic('ringStop');
    }
  }, []);

  const handleToggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      soundEngine.playThemeSwitch(next);
      triggerHaptic('toggleOn');
      return next;
    });
  }, []);

  const handleTabChange = useCallback((tab: ActiveTab) => {
    soundEngine.playTabSwitch();
    triggerHaptic('tap');
    setActiveTab((curr) => (curr === tab && tab !== 'generator' ? 'generator' : tab));
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEngine.setEnabled(next);
      if (next) soundEngine.playToggle(true);
      triggerHaptic(next ? 'toggleOn' : 'toggleOff');
      return next;
    });
  }, []);

  const handleToggleHaptics = useCallback(() => {
    setHapticsEnabledState((prev) => {
      const next = !prev;
      soundEngine.playToggle(next);
      setHapticsEnabled(next);
      if (next) triggerHaptic('toggleOn');
      return next;
    });
  }, []);

  const handleResetCamera = useCallback(() => {
    soundEngine.playClick();
    triggerHaptic('tap');
    viewportRef.current?.resetCamera();
  }, []);

  const handleToggleCollapse = useCallback(() => {
    soundEngine.playClick();
    triggerHaptic('tap');
    setDockCollapsed((prev) => !prev);
  }, []);

  const handleClearHistory = useCallback(() => {
    soundEngine.playToggle(false);
    triggerHaptic('toggleOff');
    setHistory([]);
  }, []);

  const handleDownloadPython = useCallback((code: string) => {
    soundEngine.playCopySuccess();
    triggerHaptic('copy');
    const blob = new Blob([code], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'password_generator.py';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  // Keyboard shortcuts: Space (generate), H (hide/show controls), Escape (close drawer)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleGenerate();
      } else if (e.key === 'h' || e.key === 'H') {
        handleToggleCollapse();
      } else if (e.key === 'Escape' && activeTab !== 'generator') {
        soundEngine.playClick();
        setActiveTab('generator');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, handleGenerate, handleToggleCollapse]);

  // Seed initial history entry once
  useEffect(() => {
    if (history.length === 0) {
      recordHistory(password, options);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#e8ecf1] text-slate-900 transition-colors duration-300 dark:bg-[#0c0f15] dark:text-slate-100">
      {/* Full-viewport 3D Cryptex Stage */}
      <CryptexViewport
        ref={viewportRef}
        isDark={isDark}
        initialPassword={password}
        initialPool={poolInfo.pool}
        onRingClick={handleRingClick}
        onCrankClick={handleGenerate}
        onRingLock={handleRingLock}
      />

      {/* Minimal 3-Zone Top Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-6 px-5 py-4 sm:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleTabChange('generator')}
          className="pointer-events-auto font-display text-xl font-bold tracking-tight text-slate-950 transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Cipher
        </button>

        {/* Zone 2: Clean single-line text navigation */}
        <nav
          aria-label="Primary views"
          className="pointer-events-auto flex items-center gap-5 text-sm font-medium sm:gap-7"
        >
          {(
            [
              { id: 'generator', label: 'Generator' },
              { id: 'history', label: 'History' },
              { id: 'python', label: 'Python' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleTabChange(tab.id)}
                className={`relative py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-slate-950 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-amber-700 dark:bg-amber-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme switch (1 primary header utility) */}
        <button
          type="button"
          onClick={handleToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="pointer-events-auto inline-flex min-h-[38px] items-center gap-2 rounded-full border border-slate-900/12 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:border-white/12 dark:bg-[#141a24]/95 dark:text-slate-100 dark:hover:bg-[#1c2432] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isDark ? (
            <>
              <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span className="hidden sm:inline">Light</span>
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
              <span className="hidden sm:inline">Dark</span>
            </>
          )}
        </button>
      </header>

      {/* Secondary Drawer for History / Live Python 3 Source */}
      {activeTab !== 'generator' && (
        <SecondaryDrawer
          mode={activeTab}
          history={history}
          options={options}
          onClose={() => {
            soundEngine.playClick();
            triggerHaptic('tap');
            setActiveTab('generator');
          }}
          onCopyText={handleCopyAny}
          onClearHistory={handleClearHistory}
          onDownloadPython={handleDownloadPython}
        />
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        displayPassword={displayPassword}
        options={options}
        strength={strength}
        copied={copied}
        isSpinning={isSpinning}
        copyPulseKey={copyPulseKey}
        popKey={popKey}
        soundEnabled={soundEnabled}
        hapticsEnabled={hapticsEnabled}
        collapsed={dockCollapsed}
        activePreset={activePreset}
        onToggleCollapse={handleToggleCollapse}
        onGenerate={handleGenerate}
        onCopy={handleCopyCurrent}
        onLengthChange={handleLengthChange}
        onToggleOption={handleToggleOption}
        onSelectPreset={handleSelectPreset}
        onToggleSound={handleToggleSound}
        onToggleHaptics={handleToggleHaptics}
        onResetCamera={handleResetCamera}
      />
    </div>
  );
}
