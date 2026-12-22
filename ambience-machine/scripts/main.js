import { formatRemaining } from './format.js';
import { SOUNDS } from './sounds.js';
import { loadState, saveState, newPresetName } from './presets.js';

const SLIDER_FADE_SECONDS = 0.2;
const PRESET_FADE_SECONDS = 6;

const soundsEl = document.getElementById('sounds');
const globalSoundsEl = document.getElementById('global-sounds');
const presetsEl = document.getElementById('presets');
const nextPresetEl = document.getElementById('next-preset');
const masterInput = document.getElementById('master');
const rotateSelect = document.getElementById('rotate');
const playButton = document.getElementById('btn-play');

const state = loadState();
const layers = new Map(); // sound id -> { gain, layer, pauseTimer }, created on first use
const rows = new Map(); // sound id -> { row, input, status }
let playing = false;
let draggedIndex = null; // preset being dragged, if any
let playedMs = 0; // how long the current preset has played, for rotation
let ctx = null;
let masterGain = null;
let fadeGain = null; // 1 normally; ramped by fadeOutAmbience and fadeInAmbience
let fadeOutTimer = 0; // pending pause at the end of a fade out

/** Squared so the slider feels even to the ear. */
const toGain = (percent) => (percent / 100) ** 2;

const currentPreset = () => state.presets[state.current];
const volumesFor = (sound) => (sound.global ? state.globalVolumes : currentPreset().volumes);
const volumeOf = (sound) => volumesFor(sound)[sound.id] ?? 0;

// --- Audio ---

/** Browsers only allow audio after a user gesture, so this is created lazily. */
function ensureContext() {
    if (ctx) return;
    ctx = new AudioContext();
    masterGain = ctx.createGain();
    masterGain.gain.value = toGain(state.master);
    // Keeps many loud layers from clipping.
    fadeGain = ctx.createGain();
    masterGain.connect(ctx.createDynamicsCompressor()).connect(fadeGain).connect(ctx.destination);
}

function getLayer(sound) {
    if (!layers.has(sound.id)) {
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(masterGain);
        const { row } = rows.get(sound.id);
        const layer = sound.create(gain, (failed) => {
            row.classList.toggle('failed', failed);
            row.title = failed ? 'Could not load this sound' : '';
        });
        layers.set(sound.id, { gain, layer, pauseTimer: 0 });
    }
    return layers.get(sound.id);
}

function fadeTo(param, value, seconds) {
    param.setTargetAtTime(value, ctx.currentTime, seconds / 4);
}

/** Bring one sound to its stored volume. */
function applySound(sound, fadeSeconds) {
    renderSound(sound);
    const volume = volumeOf(sound);
    const audible = playing && volume > 0;
    if (!audible && !layers.has(sound.id)) return;

    const entry = getLayer(sound);
    clearTimeout(entry.pauseTimer);
    fadeTo(entry.gain.gain, toGain(volume) * sound.boost, fadeSeconds);
    if (audible) entry.layer.play();
    else if (!playing) entry.layer.pause();
    else entry.pauseTimer = setTimeout(() => entry.layer.pause(), fadeSeconds * 1500); // once faded out
}

function cancelFade() {
    clearTimeout(fadeOutTimer);
    fadeOutTimer = 0;
    fadeGain?.gain.cancelScheduledValues(ctx.currentTime);
    fadeGain?.gain.setValueAtTime(1, ctx.currentTime);
}

function setPlaying(value) {
    cancelFade();
    playing = value;
    if (playing) {
        ensureContext();
        ctx.resume();
    } else {
        ctx?.suspend();
    }
    const label = playing ? 'Pause' : 'Play';
    playButton.setAttribute('aria-label', label);
    playButton.title = label;
    playButton.querySelector('.material-symbols-outlined').textContent = playing ? 'pause' : 'play_arrow';
}

function playOrPauseAll(value) {
    setPlaying(value);
    SOUNDS.forEach((sound) => applySound(sound, SLIDER_FADE_SECONDS));
}

function rampFade(from, to, seconds) {
    fadeGain.gain.cancelScheduledValues(ctx.currentTime);
    fadeGain.gain.setValueAtTime(from, ctx.currentTime);
    fadeGain.gain.linearRampToValueAtTime(to, ctx.currentTime + seconds);
}

export const isAmbiencePlaying = () => playing;

/** Fade everything out, then pause. */
export function fadeOutAmbience(seconds) {
    if (!playing) return;
    clearTimeout(fadeOutTimer);
    rampFade(fadeGain.gain.value, 0, seconds);
    fadeOutTimer = setTimeout(() => playOrPauseAll(false), seconds * 1000);
}

/** Start playing and fade in, or reverse a fade out that is still under way. */
export function fadeInAmbience(seconds) {
    if (playing && !fadeOutTimer) return;
    const from = playing ? fadeGain.gain.value : 0;
    playOrPauseAll(true);
    rampFade(from, 1, seconds);
}

// --- Sound sliders ---

function setSlider(input, value) {
    input.value = value;
    input.style.setProperty('--fill', `${value}%`);
}

function renderSound(sound) {
    const { row, input, status } = rows.get(sound.id);
    const volume = volumeOf(sound);
    setSlider(input, volume);
    row.classList.toggle('active', volume > 0);
    status.textContent = `${volume}%`;
}

function createSoundRow(sound) {
    const row = document.createElement('div');
    row.className = 'sound';
    row.innerHTML = `
        <span class="icon" aria-hidden="true">${sound.icon}</span>
        <label for="${sound.id}">${sound.name}</label>
        <input type="range" id="${sound.id}" min="0" max="100" />
        <span class="status muted"></span>
    `;
    const input = row.querySelector('input');
    const onSlide = () => {
        const volume = Number(input.value);
        volumesFor(sound)[sound.id] = volume;
        saveState(state);
        if (volume > 0 && !playing) {
            playOrPauseAll(true);
        } else {
            if (playing) ctx.resume();
            applySound(sound, SLIDER_FADE_SECONDS);
        }
    };
    input.addEventListener('input', onSlide);
    // On touch, only releasing the slider counts as the gesture that unlocks audio.
    input.addEventListener('change', onSlide);
    rows.set(sound.id, { row, input, status: row.querySelector('.status') });
    (sound.global ? globalSoundsEl : soundsEl).append(row);
}

// --- Presets ---

function selectPreset(index) {
    state.current = index;
    playedMs = 0;
    saveState(state);
    renderPresets();
    SOUNDS.forEach((sound) => applySound(sound, PRESET_FADE_SECONDS));
}

function removePreset(index) {
    const { name } = state.presets[index];
    if (state.presets.length === 1 || !confirm(`Delete preset "${name}"?`)) return;
    state.presets.splice(index, 1);
    if (index === state.current) {
        selectPreset(Math.min(index, state.presets.length - 1));
        return;
    }
    if (index < state.current) state.current -= 1;
    saveState(state);
    renderPresets();
}

/** Swap two presets in the list; the one that is playing stays selected. */
function swapPresets(a, b) {
    const { presets } = state;
    const selected = currentPreset();
    [presets[a], presets[b]] = [presets[b], presets[a]];
    state.current = presets.indexOf(selected);
    saveState(state);
    renderPresets();
}

function makeDraggable(row, index) {
    row.draggable = true;
    row.addEventListener('dragstart', (e) => {
        draggedIndex = index;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', ''); // some browsers need data to start a drag
        row.classList.add('dragging');
    });
    row.addEventListener('dragend', () => {
        draggedIndex = null;
        row.classList.remove('dragging');
    });
    row.addEventListener('dragover', (e) => {
        if (draggedIndex === null || draggedIndex === index) return;
        e.preventDefault(); // allows dropping here
        row.classList.add('drop-target');
    });
    row.addEventListener('dragleave', (e) => {
        if (!row.contains(e.relatedTarget)) row.classList.remove('drop-target');
    });
    row.addEventListener('drop', (e) => {
        if (draggedIndex === null || draggedIndex === index) return;
        e.preventDefault();
        const from = draggedIndex;
        draggedIndex = null;
        swapPresets(from, index);
    });
}

function editPresetName(index, nameButton) {
    const preset = state.presets[index];
    const input = document.createElement('input');
    input.className = 'name';
    input.value = preset.name;
    input.setAttribute('aria-label', 'Preset name');
    input.addEventListener('input', () => {
        preset.name = input.value.trim() || nameButton.textContent;
        saveState(state);
        renderRotation();
    });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') input.blur();
    });
    input.addEventListener('blur', () => {
        nameButton.textContent = preset.name;
        input.replaceWith(nameButton);
        row.draggable = true;
    });
    const row = nameButton.parentElement;
    row.draggable = false; // so the mouse can select text
    nameButton.replaceWith(input);
    input.focus();
    input.select();
}

function createPresetRow(preset, index) {
    const row = document.createElement('div');
    row.className = 'preset';
    row.classList.toggle('current', index === state.current);
    row.innerHTML = `
        <span class="handle material-symbols-outlined" title="Drag onto another preset to swap" aria-hidden="true">drag_indicator</span>
        <button type="button" class="name"></button>
        <button type="button" class="icon-button rename" title="Rename" aria-label="Rename preset"><span class="material-symbols-outlined" aria-hidden="true">edit</span></button>
        <button type="button" class="icon-button remove" title="Delete" aria-label="Delete preset"><span class="material-symbols-outlined" aria-hidden="true">delete</span></button>
    `;
    const nameButton = row.querySelector('.name');
    nameButton.textContent = preset.name;
    nameButton.setAttribute('aria-pressed', index === state.current);
    nameButton.addEventListener('click', () => {
        setPlaying(true);
        selectPreset(index);
    });
    row.querySelector('.rename').addEventListener('click', () => {
        if (nameButton.isConnected) editPresetName(index, nameButton);
    });
    makeDraggable(row, index);
    const removeButton = row.querySelector('.remove');
    removeButton.disabled = state.presets.length === 1;
    removeButton.addEventListener('click', () => removePreset(index));
    return row;
}

function renderPresets() {
    presetsEl.replaceChildren(...state.presets.map(createPresetRow));
    renderRotation();
}

// --- Rotation ---

const nextIndex = () => (state.current + 1) % state.presets.length;
const isRotating = () => state.rotateMinutes > 0 && state.presets.length > 1;

function renderRotation() {
    if (!isRotating()) {
        nextPresetEl.textContent = '';
        return;
    }
    const seconds = Math.max(0, Math.ceil(state.rotateMinutes * 60 - playedMs / 1000));
    nextPresetEl.textContent = `${state.presets[nextIndex()].name} in ${formatRemaining(seconds)}`;
}

let lastTick = performance.now();
setInterval(() => {
    const now = performance.now();
    if (playing) playedMs += now - lastTick;
    lastTick = now;
    // Don't rebuild the list mid-rename or mid-drag; rotate once that's finished.
    const busy = draggedIndex !== null || presetsEl.querySelector('input') !== null;
    if (playing && isRotating() && !busy && playedMs >= state.rotateMinutes * 60_000) {
        selectPreset(nextIndex());
    } else {
        renderRotation();
    }
}, 500); // under a second, so the countdown never skips one

// --- Controls ---

masterInput.addEventListener('input', () => {
    state.master = Number(masterInput.value);
    setSlider(masterInput, state.master);
    saveState(state);
    if (masterGain) fadeTo(masterGain.gain, toGain(state.master), SLIDER_FADE_SECONDS);
});

rotateSelect.addEventListener('change', () => {
    state.rotateMinutes = Number(rotateSelect.value);
    playedMs = 0;
    saveState(state);
    renderRotation();
});

playButton.addEventListener('click', () => playOrPauseAll(!playing));

document.getElementById('btn-add').addEventListener('click', () => {
    state.presets.push({ name: newPresetName(state.presets), volumes: {} });
    selectPreset(state.presets.length - 1);
    document.getElementById('presets-panel').open = true; // show the new preset
});

setSlider(masterInput, state.master);
rotateSelect.value = state.rotateMinutes;
SOUNDS.forEach((sound) => {
    createSoundRow(sound);
    renderSound(sound);
});
renderPresets();
