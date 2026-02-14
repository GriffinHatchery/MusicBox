import * as Tone from 'tone';

export class TTLS {
    public static async play(): Promise<void> {
        await Tone.start();
        const now = Tone.now();

        const synth = new Tone.Synth().toDestination();

        // Twinkle Twinkle Little Star
        let time = now;
        const notes = [
            { pitch: 'C4', duration: '4n' },
            { pitch: 'C4', duration: '4n' },
            { pitch: 'G4', duration: '4n' },
            { pitch: 'G4', duration: '4n' },
            { pitch: 'A4', duration: '4n' },
            { pitch: 'A4', duration: '4n' },
            { pitch: 'G4', duration: '2n' },
            { pitch: 'F4', duration: '4n' },
            { pitch: 'F4', duration: '4n' },
            { pitch: 'E4', duration: '4n' },
            { pitch: 'E4', duration: '4n' },
            { pitch: 'D4', duration: '4n' },
            { pitch: 'D4', duration: '4n' },
            { pitch: 'C4', duration: '2n' }
        ];

        notes.forEach(note => {
            synth.triggerAttackRelease(note.pitch, note.duration, time);
            time += Tone.Time(note.duration).toSeconds();
        });
    }
}