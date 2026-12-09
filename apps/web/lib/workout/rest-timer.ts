"use client";

import { useSyncExternalStore } from "react";

/**
 * The rest timer between sets. Stored as an end time (not a countdown) in
 * localStorage, so it keeps running correctly through a reload or a locked phone.
 */
export interface RestTimerState {
  endsAt: number;
  totalSeconds: number;
  /** The exercise just done, shown on the bar. */
  label: string;
}

const KEY = "aurafit.rest-timer";
let state: RestTimerState | null | undefined;
const listeners = new Set<() => void>();

function load(): RestTimerState | null {
  if (state !== undefined) return state;
  try {
    const raw = window.localStorage.getItem(KEY);
    state = raw ? (JSON.parse(raw) as RestTimerState) : null;
  } catch {
    state = null;
  }
  return state;
}

function save(next: RestTimerState | null) {
  state = next;
  try {
    if (next) window.localStorage.setItem(KEY, JSON.stringify(next));
    else window.localStorage.removeItem(KEY);
  } catch {
    // ignore: the timer still works for this page view
  }
  listeners.forEach((l) => l());
}

export function useRestTimer(): RestTimerState | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    load,
    () => null,
  );
}

export function startRest(seconds: number, label: string) {
  if (seconds <= 0) return save(null);
  save({ endsAt: Date.now() + seconds * 1000, totalSeconds: seconds, label });
}

export function addRest(seconds: number) {
  const current = load();
  if (!current) return;
  const base = Math.max(current.endsAt, Date.now());
  save({ ...current, endsAt: base + seconds * 1000, totalSeconds: current.totalSeconds + seconds });
}

export function stopRest() {
  save(null);
}

// ─── The alert at zero ───────────────────────────────────────────────────────

let audio: AudioContext | null = null;

/**
 * Browsers only allow sound after a tap. Call this from the tap that starts
 * the timer (completing a set), so the beep can play later.
 */
export function primeAlertSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    audio = null; // no Web Audio: vibration only
  }
}

/** Two short beeps and a vibration. Each is skipped where the device can't do it. */
export function playRestOverAlert() {
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {
    // ignore
  }
  if (!audio || audio.state !== "running") return;
  const start = audio.currentTime;
  for (const offset of [0, 0.25]) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.25, start + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.18);
    osc.connect(gain).connect(audio.destination);
    osc.start(start + offset);
    osc.stop(start + offset + 0.2);
  }
}
