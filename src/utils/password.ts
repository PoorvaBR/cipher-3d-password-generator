/**
 * Cryptographically secure password generator with unbiased rejection sampling,
 * entropy analysis, presets, and companion Python 3 generator code.
 */

export interface PasswordOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  digits: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
}

export type StrengthLevel = 'Weak' | 'Fair' | 'Strong' | 'Very strong';

export interface PasswordStrength {
  entropyBits: number;
  level: StrengthLevel;
  score: 1 | 2 | 3 | 4;
  crackTimeLabel: string;
}

export interface HistoryEntry {
  id: string;
  password: string;
  length: number;
  entropyBits: number;
  level: StrengthLevel;
  timestamp: number;
}

export const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const LOWERCASE = 'abcdefghijklmnopqrstuvwxyz';
export const DIGITS = '0123456789';
export const SYMBOLS = '!@#$%^&*()-_=+[]{}<>?';
export const AMBIGUOUS = new Set(['0', 'O', 'o', '1', 'l', 'I', '|']);

export type CharClass = 'upper' | 'lower' | 'digit' | 'symbol';

export function classifyChar(ch: string): CharClass {
  if (UPPERCASE.includes(ch)) return 'upper';
  if (LOWERCASE.includes(ch)) return 'lower';
  if (DIGITS.includes(ch)) return 'digit';
  return 'symbol';
}

function filterAmbiguous(chars: string, exclude: boolean): string {
  if (!exclude) return chars;
  return chars
    .split('')
    .filter((c) => !AMBIGUOUS.has(c))
    .join('');
}

export function getCharacterPool(options: PasswordOptions): {
  pool: string;
  sets: string[];
} {
  const sets: string[] = [];
  if (options.uppercase) sets.push(filterAmbiguous(UPPERCASE, options.excludeAmbiguous));
  if (options.lowercase) sets.push(filterAmbiguous(LOWERCASE, options.excludeAmbiguous));
  if (options.digits) sets.push(filterAmbiguous(DIGITS, options.excludeAmbiguous));
  if (options.symbols) sets.push(filterAmbiguous(SYMBOLS, options.excludeAmbiguous));

  const validSets = sets.filter((s) => s.length > 0);
  if (validSets.length === 0) {
    return { pool: LOWERCASE, sets: [LOWERCASE] };
  }
  return { pool: validSets.join(''), sets: validSets };
}

/** Unbiased cryptographic random integer in [0, max). */
function cryptoRandomInt(max: number): number {
  if (max <= 1) return 0;
  const array = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / max) * max;
  let value = 0;
  do {
    window.crypto.getRandomValues(array);
    value = array[0];
  } while (value >= limit);
  return value % max;
}

/** Fisher-Yates shuffle using CSPRNG. */
function cryptoShuffle(items: string[]): string[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function generatePassword(options: PasswordOptions): string {
  const length = Math.max(4, Math.min(32, Math.round(options.length)));
  const { pool, sets } = getCharacterPool(options);

  const chars: string[] = [];

  // Ensure at least one character from each enabled class when room allows
  if (length >= sets.length) {
    for (const set of sets) {
      chars.push(set[cryptoRandomInt(set.length)]);
    }
  }

  while (chars.length < length) {
    chars.push(pool[cryptoRandomInt(pool.length)]);
  }

  return cryptoShuffle(chars).join('');
}

export function generateSingleChar(options: PasswordOptions, avoid?: string): string {
  const { pool } = getCharacterPool(options);
  if (pool.length <= 1) return pool[0] ?? 'a';
  let ch = pool[cryptoRandomInt(pool.length)];
  if (ch === avoid) {
    ch = pool[(pool.indexOf(ch) + 1 + cryptoRandomInt(pool.length - 1)) % pool.length];
  }
  return ch;
}

export function evaluateStrength(options: PasswordOptions): PasswordStrength {
  const { pool } = getCharacterPool(options);
  const poolSize = Math.max(1, pool.length);
  const entropyBits = Math.round(options.length * Math.log2(poolSize));

  let level: StrengthLevel;
  let score: 1 | 2 | 3 | 4;
  if (entropyBits < 42) {
    level = 'Weak';
    score = 1;
  } else if (entropyBits < 64) {
    level = 'Fair';
    score = 2;
  } else if (entropyBits < 96) {
    level = 'Strong';
    score = 3;
  } else {
    level = 'Very strong';
    score = 4;
  }

  // Estimate brute-force time at 10^10 guesses/sec (modern offline GPU rig)
  const guessesPerSecond = 1e10;
  const log10Seconds = options.length * Math.log10(poolSize) - Math.log10(guessesPerSecond) - Math.log10(2);

  let crackTimeLabel: string;
  if (log10Seconds < -1) crackTimeLabel = 'under a second';
  else if (log10Seconds < 1.78) crackTimeLabel = 'seconds';
  else if (log10Seconds < 3.55) crackTimeLabel = 'minutes';
  else if (log10Seconds < 4.94) crackTimeLabel = 'hours';
  else if (log10Seconds < 6.4) crackTimeLabel = 'days';
  else if (log10Seconds < 7.5) crackTimeLabel = 'months';
  else if (log10Seconds < 9.5) crackTimeLabel = 'decades';
  else if (log10Seconds < 11.5) crackTimeLabel = 'centuries';
  else crackTimeLabel = 'millennia+';

  return { entropyBits, level, score, crackTimeLabel };
}

export const PRESETS: Record<
  'balanced' | 'pin' | 'readable' | 'maximum',
  { label: string; options: PasswordOptions }
> = {
  balanced: {
    label: 'Balanced',
    options: {
      length: 16,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: true,
      excludeAmbiguous: false,
    },
  },
  pin: {
    label: 'PIN',
    options: {
      length: 6,
      uppercase: false,
      lowercase: false,
      digits: true,
      symbols: false,
      excludeAmbiguous: false,
    },
  },
  readable: {
    label: 'Readable',
    options: {
      length: 18,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: false,
      excludeAmbiguous: true,
    },
  },
  maximum: {
    label: 'Maximum',
    options: {
      length: 28,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: true,
      excludeAmbiguous: false,
    },
  },
};

/** Generates a clean, runnable Python 3 script mirroring current UI options. */
export function buildPythonSnippet(options: PasswordOptions): string {
  const poolLines: string[] = [];
  if (options.uppercase) poolLines.push('    sets.append(string.ascii_uppercase)');
  if (options.lowercase) poolLines.push('    sets.append(string.ascii_lowercase)');
  if (options.digits) poolLines.push('    sets.append(string.digits)');
  if (options.symbols) poolLines.push(`    sets.append("${SYMBOLS}")`);
  if (poolLines.length === 0) {
    poolLines.push('    sets.append(string.ascii_lowercase)');
  }

  const ambiguousBlock = options.excludeAmbiguous
    ? `    ambiguous = set("0Oo1lI|")\n    sets = ["".join(c for c in s if c not in ambiguous) for s in sets]\n`
    : '';

  return `import secrets
import string


def generate_password(length: int = ${options.length}) -> str:
    """Generate a cryptographically secure random password."""
    sets: list[str] = []
${poolLines.join('\n')}
${ambiguousBlock}    alphabet = "".join(sets)
    if not alphabet:
        raise ValueError("Select at least one character set.")

    # Guarantee one character from each enabled class
    password = [secrets.choice(s) for s in sets[:length]]
    password += [secrets.choice(alphabet) for _ in range(length - len(password))]

    # Cryptographic shuffle
    secrets.SystemRandom().shuffle(password)
    return "".join(password)


if __name__ == "__main__":
    print(generate_password(${options.length}))
`;
}

export const ALL_RING_CHARS = `${UPPERCASE}${LOWERCASE}${DIGITS}${SYMBOLS}`;
