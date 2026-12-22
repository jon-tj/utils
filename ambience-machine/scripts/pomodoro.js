import { formatRemaining } from './format.js';
import { GONGS } from './gongs.js';
import { fadeInAmbience, fadeOutAmbience, isAmbiencePlaying } from './main.js';

const STORAGE_KEY = 'ambience-machine.pomodoro';
const FADE_SECONDS = 5;
const PHASE_NAMES = { focus: 'Focus', break: 'Break' };

const statusEl = document.getElementById('pomodoro-status');
const playButton = document.getElementById('btn-pomodoro');
const selects = {
    focus: document.getElementById('pomodoro-focus'),
    break: document.getElementById('pomodoro-break'),
    gong: document.getElementById('pomodoro-gong'),
};

const quietCheckbox = document.getElementById('pomodoro-quiet');

let phase = 'focus';
let running = false;
let endsAt = 0; // wall-clock ms, while running
let remainingMs = 0; // while not running

let quieted = false; // whether the timer has faded the ambience out
let resumeAmbience = false; // whether it was playing when that happened

// Separate from the ambience audio, so the gong rings even when that is paused.
let ctx = null;
let ringing = null;

// --- Settings ---

function loadSettings() {
    let saved = {};
    try {
        saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
    } catch {
        // disabled storage or corrupt data: use the defaults
    }
    for (const [key, select] of Object.entries(selects)) {
        if ([...select.options].some((option) => option.value === saved[key])) select.value = saved[key];
    }
    quietCheckbox.checked = saved.quiet ?? true;
}

function saveSettings() {
    const settings = { quiet: quietCheckbox.checked };
    for (const [key, select] of Object.entries(selects)) settings[key] = select.value;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
        // ignore quota / disabled storage
    }
}

// --- Gong ---

/** Must run during a click or change, or the browser blocks later sound. */
async function prepareGong() {
    ctx ??= new AudioContext();
    ctx.resume();
    try {
        await GONGS[selects.gong.value].load?.(ctx);
    } catch (err) {
        console.error('Failed to load gong:', err);
    }
}

function ring() {
    ringing?.disconnect();
    Object.values(GONGS).forEach((gong) => gong.stop?.());
    ringing = new GainNode(ctx, { gain: 0.7 });
    ringing.connect(ctx.destination);
    GONGS[selects.gong.value].ring(ctx, ringing);
}

async function previewGong() {
    await prepareGong();
    ring();
}

// --- Timer ---

const phaseMs = () => Number(selects[phase].value) * 60_000;

const secondsLeft = () => Math.max(0, (running ? endsAt - Date.now() : remainingMs) / 1000);

/** Keep the ambience silent through breaks and the last seconds before them. */
function updateAmbience() {
    const endingFocus = phase === 'focus' && running && secondsLeft() <= FADE_SECONDS;
    const quiet = quietCheckbox.checked && (phase === 'break' || endingFocus);
    if (quiet === quieted) return;
    quieted = quiet;
    if (quiet) {
        resumeAmbience = isAmbiencePlaying();
        fadeOutAmbience(endingFocus ? secondsLeft() : FADE_SECONDS);
    } else if (resumeAmbience) {
        fadeInAmbience(FADE_SECONDS);
    }
}

function render() {
    updateAmbience();
    statusEl.textContent = `${PHASE_NAMES[phase]}: ${formatRemaining(Math.ceil(secondsLeft()))}`;
    const label = running ? 'Pause' : 'Start';
    playButton.title = label;
    playButton.setAttribute('aria-label', label);
    playButton.firstElementChild.textContent = running ? 'pause' : 'play_arrow';
}

/** Begin a phase from its full length, keeping the timer running or stopped. */
function startPhase(name) {
    phase = name;
    remainingMs = phaseMs();
    endsAt = Date.now() + remainingMs;
    render();
}

function tick() {
    if (!running) return;
    if (Date.now() < endsAt) {
        render();
        return;
    }
    const next = phase === 'focus' ? 'break' : 'focus';
    if (next === 'break' || !GONGS[selects.gong.value].breakOnly) ring();
    startPhase(next);
}

// Browsers slow page timers in background tabs to once a minute, but not workers.
const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 500)'])));
ticker.addEventListener('message', tick);

playButton.addEventListener('click', () => {
    if (running) {
        remainingMs = Math.max(0, endsAt - Date.now());
    } else {
        prepareGong();
        endsAt = Date.now() + remainingMs;
    }
    running = !running;
    render();
});

document.getElementById('btn-pomodoro-reset').addEventListener('click', () => {
    running = false;
    startPhase('focus');
});

for (const name of ['focus', 'break']) {
    selects[name].addEventListener('change', () => {
        saveSettings();
        if (phase === name) startPhase(name);
    });
}

quietCheckbox.addEventListener('change', () => {
    saveSettings();
    updateAmbience();
});

selects.gong.addEventListener('change', () => {
    saveSettings();
    previewGong();
});

for (const [id, { name }] of Object.entries(GONGS)) selects.gong.add(new Option(name, id));
loadSettings();
startPhase('focus');
