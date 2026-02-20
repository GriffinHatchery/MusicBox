import { Key } from '../utils/Key';

export interface IChord {
    name: string;
    root: string; // Note name: "C", "D", "A#", etc.
    rootMidi: number; // MIDI note for the chord's root (e.g., 62 for D)
    offsets: number[]; // Semitone intervals: [0, 4, 7] for major triad

    /**
     * Check if this chord can be played in a given key
     * All notes in the chord must exist in the key's scale
     */
    canPlayInKey(key: Key | string): boolean;

    /**
     * Get the MIDI notes for this chord
     * Returns array of MIDI numbers ready to play
     * The chord always sounds the same regardless of the current key
     */
    getMidiNotes(): number[];
}
