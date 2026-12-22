const MYINSTANTS = 'https://www.myinstants.com/media/sounds/';
const ASSETS = new URL('../assets/', import.meta.url).href;

/**
 * Rings a struck-metal sound: a sum of decaying sine waves.
 * Each partial is [frequency ratio, volume, decay seconds].
 */
function strike(ctx, out, { frequency, partials, delay = 0 }) {
    const attack = 0.004;
    const start = ctx.currentTime + 0.02 + delay;
    for (const [ratio, volume, decay] of partials) {
        // Two slightly detuned waves give the slow shimmer of real metal.
        for (const detune of [-2, 2]) {
            const osc = new OscillatorNode(ctx, { frequency: frequency * ratio, detune });
            const gain = new GainNode(ctx, { gain: 0 });
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(volume / 2, start + attack);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
            osc.connect(gain).connect(out);
            osc.start(start);
            osc.stop(start + attack + decay);
        }
    }
}

function templeBell(ctx, out) {
    strike(ctx, out, {
        frequency: 220,
        partials: [[0.5, 0.2, 14.5], [1, 0.35, 12.5], [1.19, 0.18, 9], [1.5, 0.14, 7], [2, 0.18, 7], [2.67, 0.08, 3.5], [4.1, 0.05, 2]],
    });
}

function chime(ctx, out) {
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, i) => strike(ctx, out, {
        frequency,
        delay: i * 0.45,
        partials: [[1, 0.3, 7], [2.76, 0.08, 2.5], [5.4, 0.03, 1]],
    }));
}

/**
 * A recording played through a plain audio element, because MyInstants doesn't
 * allow the cross-site access that Web Audio needs.
 */
function recording(name, url, volume) {
    let audio = null;
    return {
        name,
        /** Plays it muted once during a click, so browsers allow it to play later. */
        async load() {
            if (audio) return;
            const element = new Audio(url);
            element.muted = true;
            await element.play();
            element.pause();
            element.currentTime = 0;
            element.muted = false;
            element.volume = volume;
            audio = element;
        },
        ring(ctx, out) {
            if (!audio) {
                templeBell(ctx, out); // never let the timer end silently
                return;
            }
            audio.currentTime = 0;
            audio.play().catch(() => templeBell(ctx, out));
        },
        stop: () => audio?.pause(),
    };
}

// `breakOnly` sounds announce the break but stay silent when focus starts again.
export const GONGS = {
    gong: recording('Gong', `${MYINSTANTS}shinese-gong.mp3`, 0.5),
    'soft-gong': recording('Soft gong', `${MYINSTANTS}gong-sfx.mp3`, 0.9),
    bell: { name: 'Bell', ring: templeBell },
    chime: { name: 'Chime', ring: chime },
    'jingle-1': { ...recording('Jingle 1', `${ASSETS}breaktime-jingle.wav`, 1), breakOnly: true },
    'jingle-2': { ...recording('Jingle 2', `${ASSETS}breaktime-jingle1.wav`, 1), breakOnly: true },
};
