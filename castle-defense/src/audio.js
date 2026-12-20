// Procedural sound: everything is synthesized with WebAudio (no files).
export class Sfx {
  constructor() { this.ctx = null; this.muted = false; this.musicOn = true; this.last = {}; this.step = 0; this.timer = null; }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.7; this.master.connect(this.ctx.destination);
    this.sfxG = this.ctx.createGain(); this.sfxG.gain.value = 0.55; this.sfxG.connect(this.master);
    this.musG = this.ctx.createGain(); this.musG.gain.value = 0.22; this.musG.connect(this.master);
    const len = this.ctx.sampleRate * 1; this.nbuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.nbuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  resume() { this.init(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  applyMute() { if (this.master) this.master.gain.value = this.muted ? 0 : 0.7; }
  tone(f0, dur, type = 'sine', vol = 0.3, f1 = null, delay = 0, dest = null) {
    if (!this.ctx || this.muted) return; const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfxG); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, vol = 0.3, freq = 1500, type = 'lowpass', f1 = null, delay = 0) {
    if (!this.ctx || this.muted) return; const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.nbuf; const f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = type; f.frequency.setValueAtTime(freq, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxG); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  play(n) {
    if (!this.ctx || this.muted) return;
    const now = performance.now(); const gap = { hit: 45, arrow: 60, die: 40, tesla: 70, frost: 70, cannon: 80, boom: 60 }[n] ?? 0;
    if (gap && now - (this.last[n] || 0) < gap) return; this.last[n] = now;
    switch (n) {
      case 'arrow': this.noise(0.12, 0.16, 3500, 'highpass', 900); this.tone(520, 0.1, 'triangle', 0.08, 260); break;
      case 'cannon': this.noise(0.4, 0.45, 600, 'lowpass', 90); this.tone(120, 0.3, 'sine', 0.45, 40); break;
      case 'boom': this.noise(0.6, 0.5, 900, 'lowpass', 60); this.tone(80, 0.5, 'sine', 0.5, 30); break;
      case 'frost': this.tone(1100, 0.25, 'sine', 0.12, 1800); this.tone(1650, 0.2, 'triangle', 0.05, 2400, 0.03); break;
      case 'tesla': this.noise(0.22, 0.25, 4000, 'bandpass', 800); this.tone(180, 0.2, 'sawtooth', 0.1, 1400); break;
      case 'hit': this.tone(300, 0.05, 'square', 0.05, 120); break;
      case 'die': this.tone(420, 0.18, 'triangle', 0.1, 120); this.tone(900, 0.06, 'square', 0.04, 1500, 0.02); break;
      case 'bossdie': this.noise(1.0, 0.5, 700, 'lowpass', 50); this.tone(110, 1.0, 'sawtooth', 0.3, 30); break;
      case 'build': this.tone(220, 0.12, 'square', 0.12, 330); this.noise(0.15, 0.2, 800, 'lowpass', 200); this.tone(440, 0.15, 'triangle', 0.1, 660, 0.08); break;
      case 'upgrade': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.16, null, i * 0.07)); break;
      case 'sell': this.tone(900, 0.1, 'square', 0.08, 500); this.tone(1200, 0.1, 'square', 0.08, 700, 0.07); break;
      case 'coin': this.tone(1300, 0.1, 'square', 0.07, 1900); break;
      case 'click': this.tone(700, 0.04, 'square', 0.06, 500); break;
      case 'deny': this.tone(160, 0.18, 'sawtooth', 0.12, 110); break;
      case 'leak': this.tone(90, 0.5, 'sawtooth', 0.4, 40); this.noise(0.3, 0.3, 500, 'lowpass', 100); break;
      case 'horn': this.tone(196, 0.7, 'sawtooth', 0.14, 262); this.tone(294, 0.7, 'sawtooth', 0.1, 392, 0.02); break;
      case 'boss': this.tone(70, 1.4, 'sawtooth', 0.35, 45); this.tone(75, 1.4, 'square', 0.15, 50); this.noise(1.2, 0.25, 300, 'lowpass', 80); break;
      case 'meteor': this.noise(0.9, 0.35, 2500, 'bandpass', 200); this.tone(900, 0.9, 'sawtooth', 0.12, 80); break;
      case 'freeze': this.noise(1.2, 0.3, 5000, 'highpass', 1500); [1400, 1750, 2100, 2800].forEach((f, i) => this.tone(f, 0.8, 'sine', 0.07, f * 0.7, i * 0.05)); break;
      case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.18, null, i * 0.13)); break;
      case 'lose': [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.5, 'sawtooth', 0.14, f * 0.97, i * 0.3)); break;
    }
  }
  // quiet looping background music: slow minor arpeggio + pad
  startMusic() {
    this.resume(); if (!this.ctx || this.timer) return;
    const scale = [220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3];
    const chords = [[110, 164.8, 220], [87.3, 130.8, 174.6], [98, 146.8, 196], [82.4, 123.5, 164.8]];
    this.timer = setInterval(() => {
      if (!this.ctx || !this.musicOn || this.muted) return;
      const s = this.step++;
      if (s % 16 === 0) chords[(s / 16) % 4 | 0].forEach(f => this.tone(f, 6.2, 'triangle', 0.22, null, 0, this.musG));
      const pat = [0, 2, 4, 2, 5, 4, 2, 3];
      if (s % 2 === 0) this.tone(scale[pat[(s / 2) % 8 | 0] % 8] * (s % 16 > 7 ? 1.5 : 1), 0.9, 'sine', 0.2, null, 0, this.musG);
    }, 420);
  }
  toggleMusic() { this.musicOn = !this.musicOn; }
}
