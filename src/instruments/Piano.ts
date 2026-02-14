import * as Tone from 'tone';

// Chromatic scale for MIDI conversion
const CHROMATIC = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Major scale intervals (semitones from root)
const MAJOR_SCALE_INTERVALS = [0, 2, 4, 5, 7, 9, 11];

// Natural minor scale intervals (semitones from root)
const MINOR_SCALE_INTERVALS = [0, 2, 3, 5, 7, 8, 10];

// Root MIDI note numbers for each key in octave 4
// Major keys: C, D, E, F, G, A, B
// Minor keys: Cm, Dm, Em, Fm, Gm, Am, Bm
const KEY_ROOTS: Record<string, { midi: number; scale: number[] }> = {
    // Major keys
    C: { midi: 60, scale: MAJOR_SCALE_INTERVALS },     // C4
    D: { midi: 62, scale: MAJOR_SCALE_INTERVALS },
    E: { midi: 64, scale: MAJOR_SCALE_INTERVALS },
    F: { midi: 65, scale: MAJOR_SCALE_INTERVALS },
    G: { midi: 67, scale: MAJOR_SCALE_INTERVALS },
    A: { midi: 69, scale: MAJOR_SCALE_INTERVALS },
    B: { midi: 71, scale: MAJOR_SCALE_INTERVALS },
    // Minor keys
    Cm: { midi: 60, scale: MINOR_SCALE_INTERVALS },    // C minor
    Dm: { midi: 62, scale: MINOR_SCALE_INTERVALS },    // D minor
    Em: { midi: 64, scale: MINOR_SCALE_INTERVALS },    // E minor
    Fm: { midi: 65, scale: MINOR_SCALE_INTERVALS },    // F minor
    Gm: { midi: 67, scale: MINOR_SCALE_INTERVALS },    // G minor
    Am: { midi: 69, scale: MINOR_SCALE_INTERVALS },    // A minor
    Bm: { midi: 71, scale: MINOR_SCALE_INTERVALS },    // B minor
};

// Piano range: A0 (MIDI 21) to C8 (MIDI 108)
const PIANO_MIN = 21;
const PIANO_MAX = 108;

function midiToNote(midi: number): string {
    const octave = Math.floor(midi / 12) - 1;
    const noteInOctave = midi % 12;
    const noteName = CHROMATIC[noteInOctave] ?? 'C';
    return noteName + octave;
}

export class Piano {
    private synth: Tone.Synth;
    private currentKey = 'C';
    private loop: Tone.Loop | null = null;
    private lastIndex: number | null = null;
    private tempo = 120; // BPM
    private isPlaying = false;

    constructor() {
        this.synth = new Tone.Synth({
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.005, decay: 0.1, sustain: 0.6, release: 1.0 },
        }).toDestination();
        // Set default tempo
        Tone.getTransport().bpm.value = this.tempo;
    }

    setKey(key: string): void {
        if (!KEY_ROOTS[key]) {
            console.warn(`Invalid key: ${key}`);
            return;
        }
        this.currentKey = key;
    }

    setTempo(bpm: number): void {
        if (bpm < 20 || bpm > 300) {
            console.warn(`Invalid tempo: ${bpm}. Valid range is 20–300 BPM.`);
            return;
        }
        this.tempo = bpm;
        Tone.getTransport().bpm.value = bpm;
    }

    getTempo(): number {
        return this.tempo;
    }

    setSustain(level: number): void {
        if (level < 0 || level > 1) {
            console.warn(`Invalid sustain level: ${level}. Valid range is 0–1.`);
            return;
        }
        this.synth.envelope.sustain = level;
    }

    isCurrentlyPlaying(): boolean {
        return this.isPlaying;
    }

    play(): void {
        if (this.loop) return;

        this.lastIndex = null;
        this.isPlaying = true;
        Tone.start().then(() => {
            this.startLoop();
        });
    }

    stop(): void {
        if (this.loop) {
            this.loop.stop();
            this.loop.dispose();
            this.loop = null;
        }

        this.isPlaying = false;
        Tone.getTransport().stop();
        this.synth.triggerRelease();
    }

    private startLoop(): void {
        this.loop = new Tone.Loop((time) => {
            this.playOne(time);
        }, '4n');

        this.loop.start(0);
        Tone.getTransport().start();
    }

    private playOne(time: number): void {
        const nextIndex = this.selectNextIndex();
        const keyData = KEY_ROOTS[this.currentKey];
        const rootMidi = keyData?.midi ?? 60;
        const midi = rootMidi + nextIndex;

        // Clamp to piano range
        const clampedMidi = Math.max(PIANO_MIN, Math.min(PIANO_MAX, midi));
        const note = midiToNote(clampedMidi);

        // Play note for quarter note duration to allow overlap and reduce staccato
        this.synth.triggerAttackRelease(note, '4n', time);
        this.lastIndex = nextIndex;
    }

    private selectNextIndex(): number {
        if (this.lastIndex === null) return 0; // start at root

        const keyData = KEY_ROOTS[this.currentKey];
        const scaleIntervals = keyData?.scale ?? MAJOR_SCALE_INTERVALS;
        const rootMidi = keyData?.midi ?? 60;

        // Generate all valid scale degrees within ±3 octaves (21 semitones = ~2.75 octaves)
        const validIndices: number[] = [];
        for (let octaveOffset = -3; octaveOffset <= 3; octaveOffset++) {
            for (const interval of scaleIntervals) {
                const index = octaveOffset * 12 + interval;
                const midi = rootMidi + index;

                // Only include notes within piano range
                if (midi >= PIANO_MIN && midi <= PIANO_MAX) {
                    validIndices.push(index);
                }
            }
        }

        if (validIndices.length === 0) return 0;

        // Calculate weights based on distance from last index and distance from root
        const weights = validIndices.map((idx) => {
            const distanceFromLast = Math.abs(idx - (this.lastIndex ?? 0));
            const distanceFromRoot = Math.abs(idx);
            // Gaussian centered at last note (keeps notes together) and root (pulls back)
            const sigma1 = 2;  // tightness between consecutive notes
            const sigma2 = 6;  // strength of pull back to root (higher = weaker pull)
            return Math.exp(-(distanceFromLast * distanceFromLast) / (2 * sigma1 * sigma1)) *
                Math.exp(-(distanceFromRoot * distanceFromRoot) / (2 * sigma2 * sigma2));
        });

        // Weighted random selection
        const sum = weights.reduce((a, b) => a + (b ?? 0), 0);
        if (sum === 0) return 0;

        const r = Math.random() * sum;
        let acc = 0;
        for (let i = 0; i < weights.length; i++) {
            acc += weights[i] ?? 0;
            if (r <= acc) return validIndices[i] ?? 0;
        }

        return validIndices[validIndices.length - 1] ?? 0;
    }
}