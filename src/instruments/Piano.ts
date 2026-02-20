import * as Tone from 'tone';
import { CHROMATIC, MAJOR_SCALE_INTERVALS, MINOR_SCALE_INTERVALS, KEYS, PIANO_MIN, PIANO_MAX, midiToNote } from '../utils/MusicUtils';
import { Key } from '../utils/Key';
import type { IMelodyGenerator } from './IMelodyGenerator';

export class Piano implements IMelodyGenerator {
    private synth: Tone.Synth;
    private reverb: Tone.Reverb;
    private filter: Tone.Filter;
    private currentKey: Key;
    private loop: Tone.Loop | null = null;
    private lastIndex: number | null = null;
    private tempo = 120; // BPM
    private isPlaying = false;
    private directionBias = 0; // -5 to 5, controls tendency for notes to move up (positive) or down (negative)
    private smoothness = 2; // 0.5 to 5, controls how tight/smooth the melody is (higher = smoother)
    private brightness = 0.5; // 0 = dull, 1 = bright

    // 16-note rolling buffer (4 measures * 4 notes per measure in 4/4 time)
    private noteBuffer: number[] = [];
    private currentNoteIndex = 0;

    private measureAware = true; // If true, the note selection will consider the position within the measure for more musical phrasing
    constructor() {
        // Create filter for brightness control
        this.filter = new Tone.Filter({
            frequency: 8000,
            type: 'lowpass'
        });

        // Create reverb effect for spatial sound
        this.reverb = new Tone.Reverb({
            decay: 2.5,
            wet: 0.2
        });

        this.synth = new Tone.Synth({
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.005, decay: 0.1, sustain: 0.6, release: 1.0 },
        });

        // Connect synth through filter, then reverb to destination
        this.synth.connect(this.filter);
        this.filter.connect(this.reverb);
        this.reverb.toDestination();

        // Set default tempo
        Tone.getTransport().bpm.value = this.tempo;
        // Initialize buffer with 16 slots
        this.noteBuffer = Array(16).fill(0);
        // Set default key
        this.currentKey = KEYS['C']!;
    }

    /**
     * Redirect synth output to a different destination (e.g., for volume control)
     */
    setSynthDestination(destination: Tone.ToneAudioNode): void {
        this.reverb.disconnect();
        this.reverb.connect(destination);
    }

    setKey(key: string): void {
        const keyObj = KEYS[key];
        if (!keyObj) {
            console.warn(`Invalid key: ${key}`);
            return;
        }
        this.currentKey = keyObj;
    }

    getCurrentKeyName(): string {
        return this.currentKey.name;
    }

    getCurrentKey(): Key {
        return this.currentKey;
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

    setBrightness(level: number): void {
        if (level < 0 || level > 1) {
            console.warn(`Invalid brightness: ${level}. Valid range is 0–1.`);
            return;
        }
        this.brightness = level;
        // Map 0-1 to frequency range (500 Hz dull to 8500 Hz bright)
        this.filter.frequency.value = 500 + (level * 8000);
    }

    getBrightness(): number {
        return this.brightness;
    }

    /**
     * Get the melody indices for the current measure (for harmony instruments)
     */
    getCurrentMeasureMelody(): number[] {
        const melody = [];
        for (let i = 0; i < 4; i++) {
            const noteIndex = (this.currentNoteIndex + i) % 16;
            melody.push(this.noteBuffer[noteIndex] ?? 0);
        }
        return melody;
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

        // Only start transport if it's not already running
        if (Tone.getTransport().state === 'stopped') {
            Tone.getTransport().start();
        }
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
        const rootMidi = this.currentKey.midi;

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

        const scaleIntervals = this.currentKey.scale;
        const rootMidi = this.currentKey.midi;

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