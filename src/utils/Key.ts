/**
 * Represents a musical key with its MIDI root and scale intervals
 */
export class Key {
    name: string;
    midi: number;
    scale: number[];

    constructor(name: string, midi: number, scale: number[]) {
        this.name = name;
        this.midi = midi;
        this.scale = scale;
    }
}
