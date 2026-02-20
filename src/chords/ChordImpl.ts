import type { IChord } from './IChord';
import { CHROMATIC, KEYS, PIANO_MIN, PIANO_MAX, midiToNote } from '../utils/MusicUtils';
import { Key } from '../utils/Key';

export class Chord implements IChord {
    name: string;
    root: string;
    rootMidi: number;
    offsets: number[];

    constructor(name: string, root: string, rootMidi: number, offsets: number[]) {
        this.name = name;
        this.root = root;
        this.rootMidi = rootMidi;
        this.offsets = offsets;
    }

    canPlayInKey(key: Key | string): boolean {
        // Convert string to Key if needed
        const keyObj = typeof key === 'string' ? KEYS[key] : key;

        if (!keyObj) {
            console.warn(`Key not found`);
            return false;
        }

        const scaleIntervals = keyObj.scale;
        const scaleNotes = scaleIntervals.map(interval => interval % 12);

        // All notes in the chord must be in the scale
        const rootNoteClass = CHROMATIC.indexOf(this.root);
        if (rootNoteClass === -1) {
            console.warn(`Root note "${this.root}" not found for chord "${this.name}"`);
            return false;
        }

        const chordNotes = this.offsets.map(interval => (rootNoteClass + interval) % 12);
        const isValid = chordNotes.every(noteClass => scaleNotes.includes(noteClass));

        console.log(`Chord "${this.name}" (root=${this.root}) in key ${keyObj.name}: ${isValid} (chordNotes=[${chordNotes}], scaleNotes=[${scaleNotes}])`);

        return isValid;
    }



    getMidiNotes(): number[] {
        return this.offsets.map(interval => {
            const midi = this.rootMidi + interval;
            const clamped = Math.max(PIANO_MIN, Math.min(PIANO_MAX, midi));
            return clamped;
        });
    }
}

// All chord presets organized by root note
export const CHORD_PRESETS: Record<string, Chord> = {
    // C chords (MIDI root: 60)
    'C Major': new Chord('C Major', 'C', 60, [0, 4, 7]),
    'C Minor': new Chord('C Minor', 'C', 60, [0, 3, 7]),
    'C7': new Chord('C7', 'C', 60, [0, 4, 7, 10]),
    'Cm7': new Chord('Cm7', 'C', 60, [0, 3, 7, 10]),
    'Cadd9': new Chord('Cadd9', 'C', 60, [0, 4, 7, 14]),

    // D chords (MIDI root: 62)
    'D Major': new Chord('D Major', 'D', 62, [0, 4, 7]),
    'D Minor': new Chord('D Minor', 'D', 62, [0, 3, 7]),
    'D7': new Chord('D7', 'D', 62, [0, 4, 7, 10]),

    // E chords (MIDI root: 64)
    'E Major': new Chord('E Major', 'E', 64, [0, 4, 7]),
    'E Minor': new Chord('E Minor', 'E', 64, [0, 3, 7]),
    'E7': new Chord('E7', 'E', 64, [0, 4, 7, 10]),
    'Em': new Chord('Em', 'E', 64, [0, 3, 7]),

    // F chords (MIDI root: 65)
    'F Major': new Chord('F Major', 'F', 65, [0, 4, 7]),

    // G chords (MIDI root: 67)
    'G Major': new Chord('G Major', 'G', 67, [0, 4, 7]),
    'G Minor': new Chord('G Minor', 'G', 67, [0, 3, 7]),
    'G7': new Chord('G7', 'G', 67, [0, 4, 7, 10]),

    // A chords (MIDI root: 69)
    'A Major': new Chord('A Major', 'A', 69, [0, 4, 7]),
    'A Minor': new Chord('A Minor', 'A', 69, [0, 3, 7]),
    'A7': new Chord('A7', 'A', 69, [0, 4, 7, 10]),
};

/**
 * Get valid chords for a given key
 * Returns all chords that can be played in that key
 */
export function getValidChordsForKey(key: Key | string): Chord[] {
    return Object.values(CHORD_PRESETS).filter(chord => chord.canPlayInKey(key));
}
