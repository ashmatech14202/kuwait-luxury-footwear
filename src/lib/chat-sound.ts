// Short WebAudio chime (no asset needed).
export function playChatSound(kind: 'incoming' | 'sent' = 'incoming') {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const tone = (f: number, s: number, d: number, v = 0.25) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + s);
      g.gain.exponentialRampToValueAtTime(v, ctx.currentTime + s + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + s + d);
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + s); o.stop(ctx.currentTime + s + d + 0.05);
    };
    if (kind === 'incoming') { tone(880, 0, 0.18); tone(1320, 0.18, 0.22); }
    else tone(660, 0, 0.12, 0.15);
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch { /* ignore */ }
}
