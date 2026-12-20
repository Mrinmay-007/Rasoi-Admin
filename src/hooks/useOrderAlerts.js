import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api.js';

// A short two-tone beep made in the browser (no sound file needed).
function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.connect(gain); gain.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.2;
      gain.gain.setValueAtTime(0.2, t); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.start(t); osc.stop(t + 0.2);
    });
    setTimeout(() => ctx.close(), 800);
  } catch { /* sound blocked by the browser */ }
}

// Polls one tiny endpoint every 10 s while the tab is visible; a higher newest-order id means a new order.
export default function useOrderAlerts({ enabled, onNewOrder }) {
  const q = useQuery({
    queryKey: ['order-summary'], queryFn: api.orderSummary, enabled,
    refetchInterval: 10_000, staleTime: 5_000,
  });
  const seen = useRef(null);
  const latest = q.data?.latest_id;
  useEffect(() => {
    if (latest == null) return;
    if (seen.current !== null && latest > seen.current) { beep(); onNewOrder(); }
    seen.current = Math.max(seen.current ?? 0, latest);
  }, [latest, onNewOrder]);
  return q.data;
}
