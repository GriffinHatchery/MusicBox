import * as Tone from 'tone';

const KEY_NOTES: Record<string, string[]> = {
    C: ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'],
    D: ['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C#5', 'D5'],
    E: ['E4', 'F#4', 'G#4', 'A4', 'B4', 'C#5', 'D#5', 'E5'],
    F: ['F4', 'G4', 'A4', 'Bb4', 'C5', 'D5', 'E5', 'F5'],
    G: ['G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F#5', 'G5'],
    A: ['A4', 'B4', 'C#5', 'D5', 'E5', 'F#5', 'G#5', 'A5'],
    B: ['B4', 'C#5', 'D#5', 'E5', 'F#5', 'G#5', 'A#5', 'B5'],
};

class Piano {
    private synth: Tone.Synth;
    private currentKey = 'C';
    private playing = false;
    private timerId: number | null = null;
    private lastIndex: number | null = null;

    constructor() {
        this.synth = new Tone.Synth({
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.005, decay: 0.1, sustain: 0.3, release: 0.5 },
        }).toDestination();
    }

    setKey(key: string): void {
        if (!KEY_NOTES[key]) {
            console.warn(`Invalid key: ${key}`);
            return;
        }
        this.currentKey = key;
    }

    play(): void {
        if (this.playing) return;
        this.playing = true;
        this.lastIndex = null;

        // Ensure AudioContext unlocked by user gesture
        Tone.start().then(() => {
            this.startSchedule();
        }).catch(() => {
            this.startSchedule();
        });
    }

    stop(): void {
        if (this.timerId !== null) {
            clearInterval(this.timerId);
            this.timerId = null;
        }
        this.playing = false;
        this.synth.triggerRelease();
    }

    private startSchedule(): void {
        const notes = KEY_NOTES[this.currentKey];
        if (!notes) return;

        // Play immediately, then every quarter note (500ms at 120 BPM)
        this.playOne(notes);
        this.timerId = window.setInterval(() => this.playOne(notes), 500);
    }

    private playOne(notes: string[]): void {
        if (!this.playing) return;
        const idx = this.selectNextIndex(notes);
        const note = (notes[idx] ?? notes[0]) as string;
        this.synth.triggerAttackRelease(note, '4n', Tone.now());
        this.lastIndex = idx;
    }

    private selectNextIndex(notes: string[]): number {
        if (this.lastIndex === null) return 0; // start at root

        // weight by index distance (closer indices more likely)
        const sigma = 1.2;
        const weights = notes.map((_, i) => {
            const d = Math.abs(i - this.lastIndex!);
            return Math.exp(-(d * d) / (2 * sigma * sigma));
        });

        const sum = weights.reduce((a, b) => a + (b ?? 0), 0);
        const r = Math.random() * sum;
        let acc = 0;
        for (let i = 0; i < weights.length; i++) {
            acc += weights[i] ?? 0;
            if (r <= acc) return i;
        }

        return weights.length - 1;
    }
}
