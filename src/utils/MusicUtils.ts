import { Key } from './Key';

// Chromatic scale for MIDI conversion
export const CHROMATIC = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Major scale intervals (semitones from root)
export const MAJOR_SCALE_INTERVALS = [0, 2, 4, 5, 7, 9, 11];

// Natural minor scale intervals (semitones from root)
export const MINOR_SCALE_INTERVALS = [0, 2, 3, 5, 7, 8, 10];

// Piano range: A0 (MIDI 21) to C8 (MIDI 108)
export const PIANO_MIN = 21;
export const PIANO_MAX = 108;

// All keys: C, C#, D, D#, E, F, F#, G, G#, A, A#, B (and minors)
export const KEYS: Record<string, Key> = {
    // Major keys
    C: new Key('C', 60, MAJOR_SCALE_INTERVALS),
    'C#': new Key('C#', 61, MAJOR_SCALE_INTERVALS),
    D: new Key('D', 62, MAJOR_SCALE_INTERVALS),
    'D#': new Key('D#', 63, MAJOR_SCALE_INTERVALS),
    E: new Key('E', 64, MAJOR_SCALE_INTERVALS),
    F: new Key('F', 65, MAJOR_SCALE_INTERVALS),
    'F#': new Key('F#', 66, MAJOR_SCALE_INTERVALS),
    G: new Key('G', 67, MAJOR_SCALE_INTERVALS),
    'G#': new Key('G#', 68, MAJOR_SCALE_INTERVALS),
    A: new Key('A', 69, MAJOR_SCALE_INTERVALS),
    'A#': new Key('A#', 70, MAJOR_SCALE_INTERVALS),
    B: new Key('B', 71, MAJOR_SCALE_INTERVALS),
    // Minor keys
    Cm: new Key('Cm', 60, MINOR_SCALE_INTERVALS),
    'C#m': new Key('C#m', 61, MINOR_SCALE_INTERVALS),
    Dm: new Key('Dm', 62, MINOR_SCALE_INTERVALS),
    'D#m': new Key('D#m', 63, MINOR_SCALE_INTERVALS),
    Em: new Key('Em', 64, MINOR_SCALE_INTERVALS),
    Fm: new Key('Fm', 65, MINOR_SCALE_INTERVALS),
    'F#m': new Key('F#m', 66, MINOR_SCALE_INTERVALS),
    Gm: new Key('Gm', 67, MINOR_SCALE_INTERVALS),
    'G#m': new Key('G#m', 68, MINOR_SCALE_INTERVALS),
    Am: new Key('Am', 69, MINOR_SCALE_INTERVALS),
    'A#m': new Key('A#m', 70, MINOR_SCALE_INTERVALS),
    Bm: new Key('Bm', 71, MINOR_SCALE_INTERVALS),
};

// Backward compatibility - maps key name to key data
export const KEY_ROOTS: Record<string, { midi: number; scale: number[] }> = Object.fromEntries(
    Object.entries(KEYS).map(([name, key]) => [name, { midi: key.midi, scale: key.scale }])
);

// Circle of fifths for chord progression
export const CIRCLE_OF_FIFTHS: Record<string, string[]> = {
    C: ['C', 'G', 'F'],
    'C#': ['C#', 'G#', 'F#'],
    D: ['D', 'A', 'G'],
    'D#': ['D#', 'A#', 'G#'],
    E: ['E', 'B', 'A'],
    F: ['F', 'C', 'B♭'],
    'F#': ['F#', 'C#', 'B'],
    G: ['G', 'D', 'C'],
    'G#': ['G#', 'D#', 'C#'],
    A: ['A', 'E', 'D'],
    'A#': ['A#', 'F', 'D#'],
    B: ['B', 'F#', 'E'],
    // Minor keys
    Cm: ['Cm', 'Gm', 'Fm'],
    'C#m': ['C#m', 'G#m', 'F#m'],
    Dm: ['Dm', 'Am', 'Gm'],
    'D#m': ['D#m', 'A#m', 'G#m'],
    Em: ['Em', 'Bm', 'Am'],
    Fm: ['Fm', 'Cm', 'B♭m'],
    'F#m': ['F#m', 'C#m', 'Bm'],
    Gm: ['Gm', 'Dm', 'Cm'],
    'G#m': ['G#m', 'D#m', 'C#m'],
    Am: ['Am', 'Em', 'Dm'],
    'A#m': ['A#m', 'Fm', 'D#m'],
    Bm: ['Bm', 'F#m', 'Em'],
};

export function midiToNote(midi: number): string {
    const octave = Math.floor(midi / 12) - 1;
    const noteInOctave = midi % 12;
    const noteName = CHROMATIC[noteInOctave] ?? 'C';
    return noteName + octave;
}

export function noteToMidi(note: string): number {
    const match = note.match(/([A-G]#?)(\d+)/);
    if (!match || !match[2]) return 60;

    const noteName = match[1] ?? 'C';
    const octave = parseInt(match[2], 10);
    const noteIndex = CHROMATIC.indexOf(noteName);

    if (noteIndex === -1) return 60;
    return (octave + 1) * 12 + noteIndex;
}

/**
 * Get valid chord roots for a given key
 * Returns chords whose notes all exist in the scale
 */
export function getValidChordsForKey(
    key: string,
    chordPresets: Record<string, number[]>
): string[] {
    const keyData = KEY_ROOTS[key];
    if (!keyData) return [];

    const scaleIntervals = keyData.scale;
    // Get scale notes as note classes (0-11)
    const scaleNotes = scaleIntervals.map(interval => interval % 12);

    const validChords: string[] = [];

    // Check each chord preset
    for (const [chordName, intervals] of Object.entries(chordPresets)) {
        // Extract root note from chord name (e.g., "D Major" -> "D", "Cm7" -> "C", "A#m" -> "A#")
        const rootMatch = chordName.match(/^([A-G]#?)/);
        if (!rootMatch || !rootMatch[1]) continue;

        const rootNoteName = rootMatch[1];
        const rootNoteClass = CHROMATIC.indexOf(rootNoteName);
        if (rootNoteClass === -1) continue;

        // Check if all chord notes are in the scale
        const chordNotes = intervals.map(interval => (rootNoteClass + interval) % 12);
        const allNotesInScale = chordNotes.every(noteClass =>
            scaleNotes.includes(noteClass)
        );

        if (allNotesInScale) {
            validChords.push(chordName);
        }
    }

    return validChords;
}

/**
 * Get the semitone offset of a chord's root within a given key
 * For example, in C Major, D is offset by 2 semitones
 */
export function getChordRootOffsetInKey(
    key: string,
    chordName: string
): number {
    const keyData = KEY_ROOTS[key];
    if (!keyData) return 0;

    // Extract root note from chord name (e.g., "D Major" -> "D")
    const rootMatch = chordName.match(/^([A-G]#?)/);
    if (!rootMatch || !rootMatch[1]) return 0;

    const rootNoteName = rootMatch[1];
    const rootNoteClass = CHROMATIC.indexOf(rootNoteName);
    if (rootNoteClass === -1) return 0;

    const scaleIntervals = keyData.scale;
    // Find the scale degree containing this note class
    for (const interval of scaleIntervals) {
        if ((interval % 12) === (rootNoteClass % 12)) {
            return interval;
        }
    }

    // If not found in scale, return 0 (shouldn't happen for valid chords)
    return 0;
}
