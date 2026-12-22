// Every layer has play() and pause(), both safe to call repeatedly.

const CROSSFADE_SECONDS = 4;

const curve = (fn) => Float32Array.from({ length: 65 }, (_, i) => fn((i / 64) * (Math.PI / 2)));
const FADE_IN = curve(Math.sin);
const FADE_OUT = curve(Math.cos);

/**
 * Streams a list of URLs forever, crossfading each into the next. With a single
 * URL it crossfades into itself, which hides the loop point.
 */
export class StreamLayer {
    constructor(out, urls, onFailed) {
        this.out = out;
        this.urls = urls;
        this.onFailed = onFailed; // called with true or false
        this.index = 0;
        this.failures = 0;
        this.playing = false;
        this.decks = []; // one normally, two during a crossfade
    }

    play() {
        this.playing = true;
        if (this.decks.length === 0) {
            this.failures = 0;
            this.startDeck();
        }
        this.decks.forEach((deck) => this.playDeck(deck));
    }

    pause() {
        this.playing = false;
        this.decks.forEach((deck) => deck.audio.pause());
    }

    startDeck() {
        const ctx = this.out.context;
        const audio = new Audio();
        audio.crossOrigin = 'anonymous'; // required to route it through Web Audio
        audio.src = this.urls[this.index];
        this.index = (this.index + 1) % this.urls.length;

        const fade = ctx.createGain();
        fade.gain.value = 0;
        ctx.createMediaElementSource(audio).connect(fade).connect(this.out);

        const deck = { audio, fade, started: false, handedOver: false };
        this.decks.push(deck);

        audio.addEventListener('playing', () => {
            this.failures = 0;
            this.onFailed(false);
            if (deck.started) return;
            deck.started = true;
            fade.gain.setValueCurveAtTime(FADE_IN, ctx.currentTime, this.fadeLength(audio));
        });
        audio.addEventListener('timeupdate', () => {
            const length = this.fadeLength(audio);
            if (!this.playing || deck.handedOver || !(audio.duration - audio.currentTime <= length)) return;
            this.handOver(deck);
            fade.gain.cancelScheduledValues(ctx.currentTime);
            fade.gain.setValueCurveAtTime(FADE_OUT, ctx.currentTime, length);
        });
        audio.addEventListener('ended', () => {
            this.handOver(deck);
            this.removeDeck(deck);
        });
        audio.addEventListener('error', () => {
            this.removeDeck(deck);
            this.failures += 1;
            if (deck.handedOver || this.decks.some((d) => !d.handedOver)) return;
            if (this.playing && this.failures < this.urls.length) {
                this.playDeck(this.startDeck());
            } else {
                this.onFailed(true);
            }
        });
        return deck;
    }

    handOver(deck) {
        if (deck.handedOver) return;
        deck.handedOver = true;
        this.playDeck(this.startDeck());
    }

    playDeck(deck) {
        if (!this.playing || !deck.audio.paused) return;
        // Load failures are handled by the 'error' event; an interrupted or
        // blocked play() is retried on the next user interaction.
        deck.audio.play().catch(() => {});
    }

    removeDeck(deck) {
        deck.fade.disconnect();
        this.decks = this.decks.filter((d) => d !== deck);
    }

    fadeLength(audio) {
        return Math.min(CROSSFADE_SECONDS, (audio.duration || Infinity) / 4);
    }
}

/** Makes a layer sound far away: muffled highs and mostly echo. */
export const distant = (create) => (out, onFailed) => {
    const ctx = out.context;
    const input = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 900 });

    // Decaying noise is a cheap stand-in for a recorded outdoor echo.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
        const samples = buffer.getChannelData(channel);
        for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 4;
    }
    input.connect(new ConvolverNode(ctx, { buffer })).connect(out);
    input.connect(new GainNode(ctx, { gain: 0.4 })).connect(out);

    return create(input, onFailed);
};

/** Wraps an always-running generated source, silenced while paused. */
function generatedLayer(out, build) {
    const gate = out.context.createGain();
    build(out.context, gate);
    return {
        play: () => gate.connect(out),
        pause: () => gate.disconnect(),
    };
}

function loopNoise(ctx, out, fillChannel) {
    const length = ctx.sampleRate * 20;
    const overlap = Math.floor(ctx.sampleRate / 2);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
        const samples = new Float32Array(length + overlap);
        fillChannel(samples);
        // Blend the surplus tail into the start so the loop has no click.
        for (let i = 0; i < overlap; i++) {
            const angle = (i / overlap) * (Math.PI / 2);
            samples[i] = samples[i] * Math.sin(angle) + samples[length + i] * Math.cos(angle);
        }
        buffer.copyToChannel(samples.subarray(0, length), channel);
    }
    const source = new AudioBufferSourceNode(ctx, { buffer, loop: true });
    source.connect(out);
    source.start();
}

export const whiteNoise = (out) => generatedLayer(out, (ctx, gate) => {
    loopNoise(ctx, gate, (samples) => {
        for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * 0.25;
    });
});

export const brownNoise = (out) => generatedLayer(out, (ctx, gate) => {
    loopNoise(ctx, gate, (samples) => {
        let level = 0;
        for (let i = 0; i < samples.length; i++) {
            level = (level + 0.02 * (Math.random() * 2 - 1)) / 1.02;
            samples[i] = level * 3;
        }
    });
});

/** Deep drone whose fundamental differs by 6 Hz between the ears (theta band). */
export const thetaDrone = (out) => generatedLayer(out, (ctx, gate) => {
    const tone = (frequency, pan, volume, swellHz) => {
        const osc = new OscillatorNode(ctx, { frequency });
        const gain = new GainNode(ctx, { gain: volume });
        osc.connect(gain).connect(new StereoPannerNode(ctx, { pan })).connect(gate);
        osc.start();
        if (swellHz) {
            const lfo = new OscillatorNode(ctx, { frequency: swellHz });
            lfo.connect(new GainNode(ctx, { gain: volume * 0.6 })).connect(gain.gain);
            lfo.start();
        }
    };
    tone(108, -1, 0.3);
    tone(114, 1, 0.3);
    // Slowly swelling octave and fifth around the fundamental.
    tone(55.5, 0, 0.2, 0.05);
    tone(166.5, -0.4, 0.07, 0.07);
    tone(222, 0.4, 0.05, 0.03);
});
