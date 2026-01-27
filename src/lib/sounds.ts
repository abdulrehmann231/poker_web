
// Simple synthesized sounds using Web Audio API to avoid external asset dependencies for the MVP.
// In a real production app, replace these with HTML5 Audio and .mp3 files.

class SoundManager {
    private ctx: AudioContext | null = null;
    private enabled: boolean = true;

    constructor() {
        if (typeof window !== 'undefined') {
            this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
    }

    private getContext(): AudioContext | null {
        if (!this.ctx && typeof window !== 'undefined') {
            this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        return this.ctx;
    }

    // Helper to create a beep
    private playTone(freq: number, type: OscillatorType, duration: number, startTime: number = 0, volume: number = 0.1) {
        const ctx = this.getContext();
        if (!ctx || !this.enabled) return;
        
        // Resume if suspended (browser auto-play policy)
        if (ctx.state === 'suspended') {
            ctx.resume();
        }

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime + startTime);
        
        gain.gain.setValueAtTime(volume, ctx.currentTime + startTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + startTime + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(ctx.currentTime + startTime);
        osc.stop(ctx.currentTime + startTime + duration);
    }

    // Helper for noise (card slide effect)
    private playNoise(duration: number) {
        const ctx = this.getContext();
        if (!ctx || !this.enabled) return;

        const bufferSize = ctx.sampleRate * duration;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noise = ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1000;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start();
    }

    public playChips() {
        // High pitched click
        this.playTone(2000, 'sine', 0.05, 0, 0.05);
        this.playTone(2500, 'square', 0.03, 0.01, 0.03);
    }

    public playCardDeal() {
        this.playNoise(0.15);
    }

    public playCheck() {
         this.playTone(800, 'sine', 0.1);
         this.playTone(800, 'sine', 0.1, 0.15); // Double tap
    }

    public playYourTurn() {
        // Nice chime
        this.playTone(523.25, 'sine', 0.6, 0); // C5
        this.playTone(659.25, 'sine', 0.6, 0.1); // E5
        this.playTone(783.99, 'sine', 0.8, 0.2); // G5
    }

    public playFold() {
        this.playTone(150, 'sawtooth', 0.3);
    }

    public playWin() {
        const now = 0;
        [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
            this.playTone(freq, 'triangle', 0.5, i * 0.1, 0.2);
        });
    }

    public toggle(on: boolean) {
        this.enabled = on;
    }
}

export const soundManager = new SoundManager();
