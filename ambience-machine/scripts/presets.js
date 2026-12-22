import { SOUNDS } from './sounds.js';

const STORAGE_KEY = 'ambience-machine.mix';
const DEFAULT_NAME = 'Tranquil';

/**
 * Saved state: { master, rotateMinutes, globalVolumes, current, presets: [{ name, volumes }] }
 * where `current` indexes `presets` and volumes map sound id to 0-100.
 */
export function loadState() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch {
        // disabled storage or corrupt data: use the defaults
    }
    const presets = saved?.presets?.length
        ? saved.presets
        : [{
            name: DEFAULT_NAME,
            // `saved.volumes` is the single mix stored before presets existed.
            volumes: saved?.volumes ?? { waves: 50, 'wind-in-trees': 35, birds: 30 },
        }];
    const current = Math.min(saved?.current ?? 0, presets.length - 1);
    return {
        master: saved?.master ?? 70,
        rotateMinutes: saved?.rotateMinutes ?? 0,
        globalVolumes: saved?.globalVolumes ?? takeGlobalVolumes(presets, current),
        current,
        presets,
    };
}

/** Global sounds used to be stored per preset: keep the current preset's values. */
function takeGlobalVolumes(presets, current) {
    const volumes = {};
    for (const { id } of SOUNDS.filter((sound) => sound.global)) {
        volumes[id] = presets[current].volumes[id] ?? 0;
        presets.forEach((preset) => delete preset.volumes[id]);
    }
    return volumes;
}

export function saveState(state) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // ignore quota / disabled storage
    }
}

/** "Tranquil", or "Tranquil 2", "Tranquil 3"... if that is taken. */
export function newPresetName(presets) {
    const taken = new Set(presets.map((preset) => preset.name));
    let name = DEFAULT_NAME;
    for (let i = 2; taken.has(name); i++) name = `${DEFAULT_NAME} ${i}`;
    return name;
}
