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
    private directionBias = 0; // -5 to 5, controls tendency for notes to move up (positive) or down (negative)
    private smoothness = 2; // 0.5 to 5, controls how tight/smooth the melody is (higher = smoother)

    // 16-note rolling buffer (4 measures * 4 notes per measure in 4/4 time)
    private noteBuffer: number[] = [];
    private currentNoteIndex = 0;

    private measureAware = true; // If true, the note selection will consider the position within the measure for more musical phrasing
    constructor() {
        this.synth = new Tone.Synth({
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.005, decay: 0.1, sustain: 0.6, release: 1.0 },
        }).toDestination();
        // Set default tempo
        Tone.getTransport().bpm.value = this.tempo;
        // Initialize buffer with 16 slots
        this.noteBuffer = Array(16).fill(0);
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

    setDirectionBias(bias: number): void {
        this.directionBias = bias;
    }

    getDirectionBias(): number {
        return this.directionBias;
    }

    setSmoothness(value: number): void {
        if (value < 0.5 || value > 5) {
            console.warn(`Invalid smoothness: ${value}. Valid range is 0.5 to 5.`);
            return;
        }
        this.smoothness = value;
    }

    getSmoothness(): number {
        return this.smoothness;
    }

    isCurrentlyPlaying(): boolean {
        return this.isPlaying;
    }

    play(): void {
        if (this.loop) return;

        // Initialize buffer and generate first batch
        this.lastIndex = null;
        this.currentNoteIndex = 0;
        this.noteBuffer = Array(16).fill(0);

        // Generate only the first batch; others will be generated as we play
        this.generateNextBatch(0);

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
            this.playMeasure(time);

            // Move to next measure (increment by 4 since we play 4 notes at once)
            this.currentNoteIndex = (this.currentNoteIndex + 4) % 16;

            // Generate the next measure that we're about to play
            this.generateNextBatch(this.currentNoteIndex);
            if (this.currentNoteIndex === 12) {
                this.measureAware = true; // After the first full cycle, enable measure-aware selection for more variation
            }
        }, '1n');

        this.loop.start(0);
        Tone.getTransport().start();
    }
    private generateNextBatch(startIndex: number): void {
        // Generate 4 notes for the batch starting at startIndex
        // This maintains note continuity since selectNextIndex updates lastIndex
        for (let i = 0; i < 4; i++) {
            const noteIndex = (startIndex + i) % 16;
            this.noteBuffer[noteIndex] = this.selectNextIndex(noteIndex, this.measureAware);
        }
    }
    private playMeasure(time: number): void {
        const keyData = KEY_ROOTS[this.currentKey];
        const rootMidi = keyData?.midi ?? 60;

        // Calculate quarter note duration based on current tempo
        const quarterNoteDuration = 60 / this.tempo;

        // Play 4 quarter notes sequentially to fill the measure
        for (let i = 0; i < 4; i++) {
            const noteIndex = (this.currentNoteIndex + i) % 16;
            const nextIndex = this.noteBuffer[noteIndex] ?? 0;
            const midi = rootMidi + nextIndex;

            // Clamp to piano range
            const clampedMidi = Math.max(PIANO_MIN, Math.min(PIANO_MAX, midi));
            const note = midiToNote(clampedMidi);

            // Schedule each note at its position within the measure
            this.synth.triggerAttackRelease(note, '4n', time + i * quarterNoteDuration);
        }
    }

    private selectNextIndex(noteIndex: number, measureAware: boolean): number {
        if (this.lastIndex === null) {
            this.lastIndex = 0;
            return 0; // start at root
        }
        const measureIndex = noteIndex % 4; // position within the measure (0-3)
        const measure = Math.floor(noteIndex / 4); // which measure we're in (0-3)
        const lastNoteIndexInMeasure = this.noteBuffer[noteIndex] ?? 0; // Get the  note last played at this position in the measure

        if (measureAware) {
            if (measureIndex === 0) {
                if (measure === 0) {
                    // If we're at the start of the first measure, return root note (index 0)
                    if (Math.random() < 0.6) { // 60% chance to start on root, 40% chance to start elsewhere in scale
                        this.lastIndex = 0;
                        return 0;
                    }
                }
                if (Math.random() < 0.75) { // 75% chance to repeat the last note at the start of a measure (creates motifs)
                    this.lastIndex = lastNoteIndexInMeasure;
                    return lastNoteIndexInMeasure;
                }
            }
            else if (measureIndex === 1) {
                if (Math.random() < 0.5) { // 50% chance to repeat the note from the previous beat (creates rhythmic consistency)
                    this.lastIndex = lastNoteIndexInMeasure;
                    return lastNoteIndexInMeasure;
                }
            }
            else if (measureIndex === 2) {
                if (Math.random() < 0.3) {// 30% chance to repeat the note from the previous beat (creates rhythmic consistency)
                    this.lastIndex = lastNoteIndexInMeasure;
                    return lastNoteIndexInMeasure;
                }
                else if (Math.random() < 0.3) { // 30% chance to repeat the note from the start of the measure (creates call-and-response)
                    const firstNoteIndex = this.noteBuffer[measure * 4] ?? 0;
                    this.lastIndex = firstNoteIndex;
                    return firstNoteIndex;
                }
            }
        }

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
            let directionFactor = 1;
            if (this.directionBias > 0 && idx > (this.lastIndex ?? 0)) {
                directionFactor = 1 + this.directionBias; // boost for rising notes
            }
            if (this.directionBias < 0 && idx < (this.lastIndex ?? 0)) {
                directionFactor = 1 + Math.abs(this.directionBias); // boost for falling notes
            }
            const distanceFromLast = Math.abs(idx - (this.lastIndex ?? 0));
            const sigma = 5.5 - this.smoothness;  // Invert: higher smoothness = tighter sigma
            const distanceFactor = Math.exp(-(distanceFromLast * distanceFromLast) / (2 * sigma * sigma));
            return distanceFactor * directionFactor;
        });

        // Weighted random selection
        const sum = weights.reduce((a, b) => a + (b ?? 0), 0);
        if (sum === 0) return 0;

        const r = Math.random() * sum;
        let acc = 0;
        for (let i = 0; i < weights.length; i++) {
            acc += weights[i] ?? 0;
            if (r <= acc) {
                const selectedIndex = validIndices[i] ?? 0;
                this.lastIndex = selectedIndex; // Update for next call
                return selectedIndex;
            }
        }

        const selectedIndex = validIndices[validIndices.length - 1] ?? 0;
        this.lastIndex = selectedIndex; // Update for next call
        return selectedIndex;
    }
}