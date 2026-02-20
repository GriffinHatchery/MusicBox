import * as Tone from 'tone';
import { KEYS, PIANO_MIN, PIANO_MAX } from '../utils/MusicUtils';
import { Chord, CHORD_PRESETS, getValidChordsForKey as getValidChordObjects } from '../chords';
import { Key } from '../utils/Key';

// Strumming patterns - play full chord at specified times
export const STRUMMING_PATTERNS: Record<string, Record<number, boolean>> = {
    'Whole Note': { 0: true },
    'Quarter Notes': { 0: true, 1: true, 2: true, 3: true },
    'Syncopated': { 0: true, 0.5: true, 2: true, 2.5: true },
    'Slow Syncopated': { 0: true, 1.5: true, 2: true, 3.5: true },
};

// Fingerpicking patterns - play specific notes from chord at specified times
// Pattern values are indices into the chord array
export const FINGERPICKING_PATTERNS: Record<string, Record<number, number[]>> = {
    'Arpeggio': { 0: [0], 1: [1], 2: [2], 3: [0, 1, 2] },
    'Travis': { 0: [0], 0.5: [2], 1: [1], 1.5: [2], 2: [1], 2.5: [2], 3: [0] },
    'Fingerstyle 1': { 0: [0, 2], 1: [1], 2: [0], 3: [1, 2] },
    'Fingerstyle 2': { 0: [0], 1: [1, 2], 2: [0, 1], 3: [2] },
    'Fast Arpeggio': { 0: [0], 0.25: [1], 0.5: [2], 0.75: [0], 1: [1], 1.25: [2], 1.5: [0], 1.75: [1], 2: [2], 2.25: [0], 2.5: [1], 2.75: [2], 3: [0, 1, 2] },
    'Broken': { 0: [0], 1.5: [1], 2: [2], 3.5: [0] },
};

type PlayPattern = Record<number, boolean | number[]>;

export class Guitar {
    private synth: Tone.PolySynth;
    private synthDestination: Tone.ToneAudioNode | null = null;
    private reverb: Tone.Reverb;
    private loop: Tone.Loop | null = null;
    private tempo = 120; // BPM
    private isPlaying = false;
    private currentKey: Key;
    private envelopeSettings = { attack: 0.005, decay: 0.2, sustain: 0.1, release: 0.8 };

    // User-configurable
    private currentChord: Chord;
    private pattern: PlayPattern = { 0: true, 1: true, 2: true, 3: true };
    private isFingerpicking = false; // true = fingerpicking mode, false = full chord strumming

    constructor() {
        // Create reverb effect for spatial sound
        this.reverb = new Tone.Reverb({
            decay: 2.5,
            wet: 0.25
        });

        this.synth = new Tone.PolySynth(Tone.Synth, {
            oscillator: { type: 'sawtooth' },
            envelope: this.envelopeSettings,
        });

        // Connect synth through reverb to destination
        this.synth.connect(this.reverb);
        this.reverb.toDestination();

        const defaultChord = CHORD_PRESETS['C Major'];
        this.currentChord = defaultChord ?? new Chord('Custom', 'C', 60, [0, 4, 7]);
        this.currentKey = KEYS['C']!;
        Tone.getTransport().bpm.value = this.tempo;
    }

    /**
     * Redirect synth output to a different destination (e.g., for volume control)
     */
    setSynthDestination(destination: Tone.ToneAudioNode): void {
        this.synthDestination = destination;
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
        this.envelopeSettings.sustain = level;
        // Recreate synth with updated envelope
        this.synth.dispose();
        this.synth = new Tone.PolySynth(Tone.Synth, {
            oscillator: { type: 'sawtooth' },
            envelope: this.envelopeSettings,
        });
        // Reconnect through reverb
        this.synth.connect(this.reverb);
        if (this.synthDestination) {
            this.reverb.connect(this.synthDestination);
        } else {
            this.reverb.toDestination();
        }
    }

    /**
     * Set chord by name from presets
     */
    setChordByName(chordName: string): void {
        const chord = CHORD_PRESETS[chordName];
        if (chord) {
            this.currentChord = chord;
        } else {
            console.warn(`Chord "${chordName}" not found in presets`);
        }
    }

    /**
     * Set a custom chord with direct offsets
     */
    setChord(offsets: number[], customName?: string): void {
        const name = customName ?? 'Custom';
        const root = customName?.match(/^([A-G]#?)/)?.[1] ?? 'C';
        this.currentChord = new Chord(name, root, 60, offsets);
    }

    /**
     * Set strumming pattern (plays full chord)
     */
    setStrummingPattern(patternName: string): void {
        if (STRUMMING_PATTERNS[patternName]) {
            this.pattern = STRUMMING_PATTERNS[patternName];
            this.isFingerpicking = false;
        } else {
            console.warn(`Strumming pattern "${patternName}" not found`);
        }
    }

    /**
     * Set fingerpicking pattern (plays selected notes from chord)
     */
    setFingerpickingPattern(patternName: string): void {
        if (FINGERPICKING_PATTERNS[patternName]) {
            this.pattern = FINGERPICKING_PATTERNS[patternName];
            this.isFingerpicking = true;
        } else {
            console.warn(`Fingerpicking pattern "${patternName}" not found`);
        }
    }

    /**
     * Directly set custom pattern
     * For strumming: { 0: true, 1: true, 2: true, 3: true }
     * For fingerpicking: { 0: [0, 2], 1: [1], 2: [0], 3: [1, 2] }
     */
    setCustomPattern(pattern: PlayPattern, isFingerpicking: boolean): void {
        this.pattern = pattern;
        this.isFingerpicking = isFingerpicking;
    }

    /**
     * Get currently selected chord
     */
    getCurrentChord(): Chord {
        return this.currentChord;
    }

    /**
     * Get all valid chords for the current key
     */
    getValidChords(): Chord[] {
        return getValidChordObjects(this.currentKey);
    }

    getPattern(): PlayPattern {
        return this.pattern;
    }

    isFingerpickingMode(): boolean {
        return this.isFingerpicking;
    }

    isCurrentlyPlaying(): boolean {
        return this.isPlaying;
    }

    play(): void {
        if (this.loop) return;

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
    }

    private startLoop(): void {
        this.loop = new Tone.Loop((time) => {
            const quarterNoteDuration = 60 / this.tempo;
            const offsets = Object.keys(this.pattern)
                .map(k => parseFloat(k))
                .sort((a, b) => a - b);

            for (let i = 0; i < offsets.length; i++) {
                const offset = offsets[i]!;
                const playData = this.pattern[offset]!;
                const strumTime = time + (offset * quarterNoteDuration);

                // Calculate duration until next note or end of measure
                const nextOffset = offsets[i + 1] ?? 4; // 4 = end of whole note measure
                const durationInQuarters = nextOffset - offset;
                const duration = this.quartersToDuration(durationInQuarters);

                if (this.isFingerpicking && Array.isArray(playData)) {
                    this.playFingers(strumTime, playData, duration);
                } else if (playData === true) {
                    this.playStrum(strumTime, duration);
                }
            }
        }, '1n');

        this.loop.start(0);

        // Only start transport if it's not already running
        if (Tone.getTransport().state === 'stopped') {
            Tone.getTransport().start();
        }
    }

    private quartersToDuration(quarters: number): string {
        // Convert quarter note count to Tone.js duration format
        const denominators: Record<number, string> = {
            4: '1n',    // whole note
            2: '2n',    // half note
            1: '4n',    // quarter note
            0.5: '8n',  // eighth note
            0.25: '16n', // sixteenth note
            0.125: '32n', // thirty-second note
        };
        return denominators[quarters] ?? `${quarters}n`;
    }

    private playStrum(time: number, duration: string): void {
        const midiNotes = this.currentChord.getMidiNotes();
        if (midiNotes.length === 0) return;

        try {
            this.synth.triggerAttackRelease(
                midiNotes.map(midi => this.midiToNote(midi)),
                duration,
                time
            );
        } catch (e) {
            console.error('Error playing chord:', e);
        }
    }

    private playFingers(time: number, noteIndices: number[], duration: string): void {
        const allNotes = this.currentChord.getMidiNotes();
        if (allNotes.length === 0) return;

        const notes = noteIndices
            .filter(idx => idx >= 0 && idx < allNotes.length)
            .map(idx => {
                const note = allNotes[idx];
                return note !== undefined ? this.midiToNote(note) : '';
            })
            .filter(n => n !== '');

        if (notes.length === 0) return;

        try {
            this.synth.triggerAttackRelease(notes, duration, time);
        } catch (e) {
            console.error('Error playing fingers:', e);
        }
    }

    private midiToNote(midi: number): string {
        const CHROMATIC = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const octave = Math.floor(midi / 12) - 1;
        const noteInOctave = midi % 12;
        const noteName = CHROMATIC[noteInOctave] ?? 'C';
        return noteName + octave;
    }
}
