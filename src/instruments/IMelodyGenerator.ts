import { Key } from '../utils/Key';

/**
 * Interface for instruments that generate melodies
 * Allows other instruments (harmony, bass, etc.) to sync with and respond to the melody
 */
export interface IMelodyGenerator {
    /**
     * Get the melody notes for the current measure
     * Returns array of scale degree offsets from the root
     */
    getCurrentMeasureMelody(): number[];

    /**
     * Get the current key the melody is in
     */
    getCurrentKey(): Key;

    /**
     * Get the current tempo in BPM
     */
    getTempo(): number;

    /**
     * Check if the melody generator is currently playing
     */
    isCurrentlyPlaying(): boolean;
}
