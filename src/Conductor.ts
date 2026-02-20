import * as Tone from 'tone';
import { Piano } from './instruments/Piano';
import { Guitar } from './instruments/Guitar';

/**
 * Convert decibels to linear gain value
 * Formula: 10^(dB/20)
 */
function dbToGain(db: number): number {
    return Math.pow(10, db / 20);
}

/**
 * Conductor orchestrates multiple instruments playing together
 * Manages shared timing, individual volume, and enabled/disabled states
 */
export class Conductor {
    private piano: Piano;
    private guitar: Guitar;
    private isPlaying = false;
    private pianoEnabled = true;
    private guitarEnabled = true;
    private pianoVolume = 0; // dB
    private guitarVolume = 0; // dB

    // Gain nodes for volume control
    private pianoGain: Tone.Gain;
    private guitarGain: Tone.Gain;

    constructor() {
        // Create gain nodes before instruments, so they can route through them
        this.pianoGain = new Tone.Gain(dbToGain(this.pianoVolume)).toDestination();
        this.guitarGain = new Tone.Gain(dbToGain(this.guitarVolume)).toDestination();

        // Create instruments
        this.piano = new Piano();
        this.guitar = new Guitar();

        // Reroute outputs through gain nodes
        this.piano.setSynthDestination(this.pianoGain);
        this.guitar.setSynthDestination(this.guitarGain);
    }

    /**
     * Start playing all enabled instruments
     */
    play(): void {
        if (this.isPlaying) return;

        this.isPlaying = true;
        Tone.start().then(() => {
            if (this.pianoEnabled) {
                this.piano.play();
            }
            if (this.guitarEnabled) {
                this.guitar.play();
            }
        });
    }

    /**
     * Stop all instruments and the transport
     */
    stop(): void {
        this.piano.stop();
        this.guitar.stop();
        Tone.getTransport().stop();
        this.isPlaying = false;
    }

    /**
     * Enable/disable Piano playback (continues calculating notes)
     */
    setPianoEnabled(enabled: boolean): void {
        this.pianoEnabled = enabled;

        if (this.isPlaying) {
            if (enabled) {
                this.piano.play();
            } else {
                this.piano.stop();
            }
        }
    }

    /**
     * Enable/disable Guitar playback (continues calculating notes)
     */
    setGuitarEnabled(enabled: boolean): void {
        this.guitarEnabled = enabled;

        if (this.isPlaying) {
            if (enabled) {
                this.guitar.play();
            } else {
                this.guitar.stop();
            }
        }
    }

    /**
     * Check if piano is currently enabled
     */
    isPianoEnabled(): boolean {
        return this.pianoEnabled;
    }

    /**
     * Check if guitar is currently enabled
     */
    isGuitarEnabled(): boolean {
        return this.guitarEnabled;
    }

    /**
     * Check if any instrument is playing
     */
    isCurrentlyPlaying(): boolean {
        return this.isPlaying;
    }

    /**
     * Set volume for piano in decibels (-∞ to +12 dB typical range)
     */
    setPianoVolume(decibels: number): void {
        this.pianoVolume = decibels;
        this.pianoGain.gain.value = dbToGain(decibels);
    }

    /**
     * Set volume for guitar in decibels (-∞ to +12 dB typical range)
     */
    setGuitarVolume(decibels: number): void {
        this.guitarVolume = decibels;
        this.guitarGain.gain.value = dbToGain(decibels);
    }

    /**
     * Get current piano volume in decibels
     */
    getPianoVolume(): number {
        return this.pianoVolume;
    }

    /**
     * Get current guitar volume in decibels
     */
    getGuitarVolume(): number {
        return this.guitarVolume;
    }

    /**
     * Set key for both instruments
     */
    setKey(key: string): void {
        this.piano.setKey(key);
        this.guitar.setKey(key);
    }

    /**
     * Set tempo (BPM) for both instruments
     */
    setTempo(bpm: number): void {
        this.piano.setTempo(bpm);
        this.guitar.setTempo(bpm);
    }

    /**
     * Get piano instance for direct control
     */
    getPiano(): Piano {
        return this.piano;
    }

    /**
     * Get guitar instance for direct control
     */
    getGuitar(): Guitar {
        return this.guitar;
    }
}
