/**
 * 确定性伪随机数生成器（Mulberry32），仅在调用方显式传入整数 seed（如回归测试 / 可重复盘面对照）时启用；
 * 常规线上运行（未传 seed）始终继续使用 Web Crypto `crypto.getRandomValues` 真随机。
 */
export interface SeededRng {
  nextUint32: () => number;
  nextInt: (maxExclusive: number) => number;
  nextBit: () => 0 | 1;
  nextBytes: (len: number) => Uint8Array;
  shuffle: <T>(items: readonly T[]) => T[];
}

export function createSeededRng(seed: number): SeededRng {
  let state = (Math.trunc(seed) >>> 0) || 0x9e3779b9;

  const nextUint32 = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };

  const nextInt = (maxExclusive: number): number => {
    if (maxExclusive <= 1) return 0;
    return nextUint32() % maxExclusive;
  };

  const nextBit = (): 0 | 1 => ((nextUint32() & 1) as 0 | 1);

  const nextBytes = (len: number): Uint8Array => {
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      out[i] = nextUint32() & 0xff;
    }
    return out;
  };

  const shuffle = <T,>(items: readonly T[]): T[] => {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = nextInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  return { nextUint32, nextInt, nextBit, nextBytes, shuffle };
}

export function resolveEngineNow(timestamp?: string): Date {
  if (!timestamp) return new Date();
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}
