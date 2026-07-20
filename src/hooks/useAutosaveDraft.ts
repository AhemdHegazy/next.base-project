import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type AutosaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export interface AutosaveResult {
  status: AutosaveStatus;
  isDirty: boolean;
  isSaving: boolean;
  hasPendingSave: boolean;
  consecutiveFailures: number;
  lastSavedAt: Date | null;
  error: unknown;
  saveNow: () => Promise<boolean>;
  retry: () => Promise<boolean>;
  cancel: () => void;
}

interface AutosaveOptions<V> {
  enabled: boolean;
  delay?: number;
  serializer?: (value: V) => string;
  isEqual?: (a: V, b: V) => boolean;
}

type TimerHandle = ReturnType<typeof setTimeout>;

interface Snapshot {
  status: AutosaveStatus;
  isDirty: boolean;
  isSaving: boolean;
  hasPendingSave: boolean;
  consecutiveFailures: number;
  lastSavedAt: Date | null;
  error: unknown;
}

const cleanSnapshot: Snapshot = {
  status: 'idle',
  isDirty: false,
  isSaving: false,
  hasPendingSave: false,
  consecutiveFailures: 0,
  lastSavedAt: null,
  error: null,
};

function stableStringify(value: unknown): string {
  return JSON.stringify(normalizeForStringify(value));
}

function normalizeForStringify(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeForStringify);
  if (value && typeof value === 'object') {
    if (value instanceof Date) return value.toJSON();

    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((acc, key) => {
        const item = (value as Record<string, unknown>)[key];
        if (item !== undefined) acc[key] = normalizeForStringify(item);
        return acc;
      }, {});
  }

  return value;
}

/**
 * Debounced draft autosave with a single-flight queue.
 *
 * The initial value is treated as already saved. After that, edits mark the
 * draft dirty, debounce into one save, and if another edit arrives while a save
 * is active the latest value is queued and saved immediately after the active
 * request settles. Old request results can never mark newer content as saved.
 */
export function useAutosaveDraft<V>(
  value: V,
  save: (value: V) => Promise<void>,
  {
    enabled,
    delay = 2000,
    serializer = stableStringify,
    isEqual,
  }: AutosaveOptions<V>,
): AutosaveResult {
  const serialized = serializer(value);
  const initialSerialized = useMemo(() => serialized, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [snapshot, setSnapshot] = useState<Snapshot>(cleanSnapshot);

  const saveRef = useRef(save);
  const enabledRef = useRef(enabled);
  const delayRef = useRef(delay);
  const isEqualRef = useRef(isEqual);

  const latestValueRef = useRef(value);
  const latestSerializedRef = useRef(initialSerialized);
  const lastSavedValueRef = useRef(value);
  const lastSavedSerializedRef = useRef(initialSerialized);

  const timerRef = useRef<TimerHandle | null>(null);
  const inFlightRef = useRef(false);
  const activePromiseRef = useRef<Promise<boolean> | null>(null);
  const queuedRef = useRef(false);
  const mountedRef = useRef(true);
  const generationRef = useRef(0);
  const requestSeqRef = useRef(0);

  const consecutiveFailuresRef = useRef(0);
  const lastSavedAtRef = useRef<Date | null>(null);
  const errorRef = useRef<unknown>(null);

  saveRef.current = save;
  enabledRef.current = enabled;
  delayRef.current = delay;
  isEqualRef.current = isEqual;
  latestValueRef.current = value;
  latestSerializedRef.current = serialized;

  const valuesEqual = useCallback((a: V, aKey: string, b: V, bKey: string) => {
    const equal = isEqualRef.current;
    return equal ? equal(a, b) : aKey === bKey;
  }, []);

  const hasUnsavedValue = useCallback(() => (
    !valuesEqual(
      latestValueRef.current,
      latestSerializedRef.current,
      lastSavedValueRef.current,
      lastSavedSerializedRef.current,
    )
  ), [valuesEqual]);

  const clearTimer = useCallback(() => {
    if (timerRef.current == null) return;
    clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const publish = useCallback(() => {
    if (!mountedRef.current) return;

    const isDirty = enabledRef.current && hasUnsavedValue();
    const isSaving = inFlightRef.current;
    const hasPendingSave = timerRef.current != null || queuedRef.current;
    const error = errorRef.current;

    const status: AutosaveStatus = isSaving
      ? 'saving'
      : error && isDirty
        ? 'error'
        : isDirty
          ? 'dirty'
          : lastSavedAtRef.current
            ? 'saved'
            : 'idle';

    setSnapshot({
      status,
      isDirty,
      isSaving,
      hasPendingSave,
      consecutiveFailures: consecutiveFailuresRef.current,
      lastSavedAt: lastSavedAtRef.current,
      error,
    });
  }, [hasUnsavedValue]);

  const cancel = useCallback(() => {
    clearTimer();
    queuedRef.current = false;
    generationRef.current += 1;
    errorRef.current = null;
    publish();
  }, [clearTimer, publish]);

  const runSave = useCallback(async (): Promise<boolean> => {
    if (!enabledRef.current || !mountedRef.current) {
      clearTimer();
      queuedRef.current = false;
      publish();
      return false;
    }

    clearTimer();

    if (!hasUnsavedValue()) {
      queuedRef.current = false;
      errorRef.current = null;
      publish();
      return true;
    }

    if (inFlightRef.current) {
      queuedRef.current = true;
      publish();
      const active = activePromiseRef.current;
      if (active) await active;
      return !enabledRef.current || !hasUnsavedValue() ? true : runSave();
    }

    const requestId = ++requestSeqRef.current;
    const generation = generationRef.current;
    const valueAtRequest = latestValueRef.current;
    const serializedAtRequest = latestSerializedRef.current;

    inFlightRef.current = true;
    errorRef.current = null;
    publish();

    const active = (async () => {
      try {
        await saveRef.current(valueAtRequest);
      } catch (error) {
        if (
          mountedRef.current
          && generationRef.current === generation
          && requestSeqRef.current === requestId
        ) {
          consecutiveFailuresRef.current += 1;
          errorRef.current = error;
        }
        return false;
      } finally {
        if (requestSeqRef.current === requestId) {
          inFlightRef.current = false;
          activePromiseRef.current = null;
        }
      }

      if (
        mountedRef.current
        && generationRef.current === generation
        && requestSeqRef.current === requestId
        && valuesEqual(
          latestValueRef.current,
          latestSerializedRef.current,
          valueAtRequest,
          serializedAtRequest,
        )
      ) {
        lastSavedValueRef.current = valueAtRequest;
        lastSavedSerializedRef.current = serializedAtRequest;
        lastSavedAtRef.current = new Date();
        consecutiveFailuresRef.current = 0;
        errorRef.current = null;
      } else if (generationRef.current === generation && enabledRef.current) {
        queuedRef.current = true;
      }

      return true;
    })();

    activePromiseRef.current = active;
    const ok = await active;

    if (
      mountedRef.current
      && generationRef.current === generation
      && queuedRef.current
      && enabledRef.current
      && hasUnsavedValue()
    ) {
      queuedRef.current = false;
      publish();
      return runSave();
    }

    if (generationRef.current === generation) queuedRef.current = false;
    publish();
    return ok && !hasUnsavedValue();
  }, [clearTimer, hasUnsavedValue, publish, valuesEqual]);

  const schedule = useCallback(() => {
    if (!enabledRef.current || !hasUnsavedValue()) {
      publish();
      return;
    }

    if (inFlightRef.current) {
      queuedRef.current = true;
      publish();
      return;
    }

    clearTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void runSave();
    }, delayRef.current);
    publish();
  }, [clearTimer, hasUnsavedValue, publish, runSave]);

  const saveNow = useCallback(async () => {
    return runSave();
  }, [runSave]);

  const retry = useCallback(async () => {
    errorRef.current = null;
    publish();
    return runSave();
  }, [publish, runSave]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimer();
      queuedRef.current = false;
      generationRef.current += 1;
    };
  }, [clearTimer]);

  useEffect(() => {
    if (!enabled) {
      cancel();
      publish();
      return;
    }

    schedule();
  }, [enabled, serialized, cancel, publish, schedule]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!snapshot.isDirty) return;

    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      void runSave();
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [runSave, snapshot.isDirty]);

  return useMemo(() => ({
    ...snapshot,
    saveNow,
    retry,
    cancel,
  }), [cancel, retry, saveNow, snapshot]);
}

export type AutosaveState = AutosaveStatus;
