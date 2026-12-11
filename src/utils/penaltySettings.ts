import { useEffect, useState } from 'react';
import { PenaltyIntensity, getPenaltiesByIntensity } from '../data/courtData';
import { resolvePoolWithCustom } from './customContentStorage';
import { pickUnseenItem } from './usedItemsMemory';

const STORAGE_KEY = 'qada_penalty_intensity_v1';
const CHANGE_EVENT = 'qada:penalty-intensity-change';

export function isValidPenaltyIntensity(value: unknown): value is PenaltyIntensity {
  return value === 'chill' || value === 'goofy' || value === 'energetic';
}

export function getPenaltyIntensity(): PenaltyIntensity {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (isValidPenaltyIntensity(raw)) {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'chill';
}

export function setPenaltyIntensity(next: PenaltyIntensity): void {
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage write errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<PenaltyIntensity>(CHANGE_EVENT, { detail: next }));
  }
}

export function usePenaltyIntensity(): [PenaltyIntensity, (next: PenaltyIntensity) => void] {
  const [intensity, setIntensityState] = useState<PenaltyIntensity>(() => getPenaltyIntensity());

  useEffect(() => {
    const handleCustomEvent = (event: Event) => {
      const detail = (event as CustomEvent<PenaltyIntensity>).detail;
      if (isValidPenaltyIntensity(detail)) {
        setIntensityState(detail);
      } else {
        setIntensityState(getPenaltyIntensity());
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        setIntensityState(getPenaltyIntensity());
      }
    };
    window.addEventListener(CHANGE_EVENT, handleCustomEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, handleCustomEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const update = (next: PenaltyIntensity) => {
    setIntensityState(next);
    setPenaltyIntensity(next);
  };

  return [intensity, update];
}

export function drawCleanPenalty(
  intensity: PenaltyIntensity,
  excludeText?: string | null
): string {
  const basePool = getPenaltiesByIntensity(intensity);
  const pool = resolvePoolWithCustom(basePool, 'dares');
  const bucketKey = `court_dares_${intensity}`;

  let candidate = pickUnseenItem(bucketKey, pool);
  if (excludeText && candidate === excludeText && pool.length > 1) {
    const secondTry = pickUnseenItem(bucketKey, pool);
    if (secondTry !== excludeText) {
      return secondTry;
    }
    const alternatives = pool.filter((item) => item !== excludeText);
    if (alternatives.length > 0) {
      return alternatives[Math.floor(Math.random() * alternatives.length)];
    }
  }
  return candidate;
}
