const STORAGE_KEY = 'bakasa_used_items';

type UsedItemsStore = Record<string, string[]>;

let memoryCache: Map<string, string[]> | null = null;

function ensureCache(): Map<string, string[]> {
  if (memoryCache !== null) {
    return memoryCache;
  }

  const next = new Map<string, string[]>();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [key, value] of Object.entries(parsed as UsedItemsStore)) {
          if (Array.isArray(value)) {
            next.set(
              key,
              Array.from(new Set(value.filter((item): item is string => typeof item === 'string')))
            );
          }
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }

  memoryCache = next;
  return next;
}

function persistCache(cache: Map<string, string[]>): void {
  try {
    const serializable: UsedItemsStore = {};
    cache.forEach((list, key) => {
      if (list.length > 0) {
        serializable[key] = list;
      }
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota errors
  }
}

function shuffleArray<T>(input: T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sanitizeBucketUsed(rawUsed: string[] | undefined, uniqueItems: string[]): string[] {
  if (!rawUsed || rawUsed.length === 0) return [];
  const validSet = new Set(uniqueItems);
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of rawUsed) {
    if (validSet.has(item) && !seen.has(item)) {
      seen.add(item);
      cleaned.push(item);
    }
  }
  return cleaned;
}

/**
 * Picks a single unseen item from the given bucket.
 * Strictly never repeats until 100% of unique items in the bucket have been used.
 */
export function pickUnseenItem(bucketKey: string, items: string[]): string {
  const uniqueItems = Array.from(new Set(items));
  if (uniqueItems.length === 0) return '';
  if (uniqueItems.length === 1) return uniqueItems[0];

  const cache = ensureCache();
  let used = sanitizeBucketUsed(cache.get(bucketKey), uniqueItems);
  let usedSet = new Set(used);
  let unseen = uniqueItems.filter((item) => !usedSet.has(item));

  // Reset strictly only when 100% of items in this bucket have been exhausted
  if (unseen.length === 0) {
    used = [];
    usedSet = new Set();
    unseen = [...uniqueItems];
  }

  const chosen = unseen[Math.floor(Math.random() * unseen.length)];
  cache.set(bucketKey, [...used, chosen]);
  persistCache(cache);
  return chosen;
}

/**
 * Picks N distinct unseen items from the given bucket (e.g., for multi-turn rounds).
 * Strictly exhausts all remaining unseen items before resetting the cycle.
 */
export function pickUnseenBatch(bucketKey: string, items: string[], count: number): string[] {
  const uniqueItems = Array.from(new Set(items));
  if (uniqueItems.length === 0 || count <= 0) return [];

  const targetCount = Math.min(count, uniqueItems.length);
  const cache = ensureCache();
  let used = sanitizeBucketUsed(cache.get(bucketKey), uniqueItems);
  const usedSet = new Set(used);

  const unseen = shuffleArray(uniqueItems.filter((item) => !usedSet.has(item)));
  const picked: string[] = [];

  for (const item of unseen) {
    if (picked.length >= targetCount) break;
    picked.push(item);
  }

  let nextUsed: string[];
  if (picked.length < targetCount) {
    // Remaining unseen items were exhausted 100%; start fresh cycle for the remainder
    const pickedSet = new Set(picked);
    const freshPool = shuffleArray(uniqueItems.filter((item) => !pickedSet.has(item)));
    const overflowPicked: string[] = [];
    for (const item of freshPool) {
      if (picked.length + overflowPicked.length >= targetCount) break;
      overflowPicked.push(item);
    }
    picked.push(...overflowPicked);
    // Keep track of items drawn in the newly started cycle
    nextUsed = [...overflowPicked];
  } else {
    nextUsed = [...used, ...picked];
    if (nextUsed.length >= uniqueItems.length) {
      nextUsed = [];
    }
  }

  cache.set(bucketKey, nextUsed);
  persistCache(cache);
  return picked;
}

export function resetAllUsedItems(): void {
  memoryCache = new Map();
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function getUsedItemsCount(): number {
  const cache = ensureCache();
  let total = 0;
  cache.forEach((list) => {
    total += list.length;
  });
  return total;
}

