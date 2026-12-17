import { PERSONS, TENSES, VERBS, checkTypedAnswer, conjugate, makeQuestion } from './conjugation.js';

const STORAGE_KEY = 'conjugacao-practice';
const TENSE_IDS = Object.keys(TENSES);
const KEY_TO_INDEX = {
    ArrowUp: 0, w: 0, W: 0,
    ArrowLeft: 1, a: 1, A: 1,
    ArrowRight: 2, d: 2, D: 2,
    ArrowDown: 3, s: 3, S: 3,
};
const FEEDBACK_MS = { correct: 500, wrong: 2500 };
// Sampling: forms lagging the most-sampled form by 2+ samples get boosted,
// and likelihood is divided by 1 + BETA * accuracy (EMA) to punish mastered forms
const UNDERSAMPLED_BOOST = 10;
const UNDERSAMPLED_GAP = 2;
const BETA = 2;
const EMA_INITIAL = 0.5;
const EMA_WARMUP_UPDATES = 5;
const EMA_ALPHA_WARMUP = 0.5;
const EMA_ALPHA = 0.2;
const NO_REPEAT_WITHIN = 2;
const START_LIVES = 3;
// Blues ramp from the shared theme, light (low accuracy) to dark (high accuracy)
const RAMP = ['#A5CDE3', '#78B5D8', '#4F9BCB', '#2F7FBC', '#1662AA', '#08448A', '#08306B'];
const UNTRIED = '#e8e8e8';

const tenseSelect = document.getElementById('tense');
const limitSelect = document.getElementById('limit');
const inputSelect = document.getElementById('input-mode');
const gameSection = document.querySelector('.game');
const typedForm = document.getElementById('typed-form');
const typedInput = document.getElementById('typed-input');
const btnStart = document.getElementById('btn-start');
const btnReset = document.getElementById('btn-reset');
const promptEl = document.getElementById('prompt');
const feedbackEl = document.getElementById('feedback');
const timerFill = document.querySelector('.timer-fill');
const optionButtons = [...document.querySelectorAll('.option')];
const canvas = document.getElementById('heatmap');
const tooltip = document.getElementById('tooltip');
const worstList = document.getElementById('worst-list');
const slot = (name) => document.querySelector(`[data-slot="${name}"]`);

// stats["verb,tense,person"] = [attempts, errors, totalMs, emaAccuracy]
let state = load();
let game = { phase: 'idle', question: null, startedAt: 0, timeoutId: null, recentKeys: [] };
let session = newSession();
let hoverCell = null;

function load() {
    const fallback = {
        settings: { tense: 'all', limit: 10, input: 'typing' },
        stats: {},
        highScores: {},
    };
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (!saved) return fallback;
        return {
            settings: { ...fallback.settings, ...saved.settings },
            stats: saved.stats ?? {},
            highScores: saved.highScores ?? {},
        };
    } catch {
        return fallback;
    }
}

function save() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
        console.error('Failed to save conjugation stats:', err);
    }
}

/* Question selection */

const statKey = ({ verb, tense, person }) => `${verb},${tense},${person}`;

function allForms(tenses = TENSE_IDS) {
    return VERBS.flatMap((verb) =>
        tenses.flatMap((tense) => PERSONS.map((person) => ({ verb, tense, person }))),
    );
}

function emaAccuracy(entry) {
    return entry ? entry[3] : EMA_INITIAL;
}

function buildPool() {
    const forms = allForms(state.settings.tense === 'all' ? TENSE_IDS : [state.settings.tense]);
    const mostSamples = Math.max(...forms.map((f) => state.stats[statKey(f)]?.[0] ?? 0));
    const threshold = Math.max(UNDERSAMPLED_GAP, mostSamples) - UNDERSAMPLED_GAP;
    let total = 0;
    const pool = forms.map((form) => {
        const key = statKey(form);
        const entry = state.stats[key];
        let likelihood = 1;
        if ((entry?.[0] ?? 0) <= threshold) likelihood *= UNDERSAMPLED_BOOST;
        likelihood /= 1 + BETA * emaAccuracy(entry);
        total += likelihood;
        return { ...form, key, cumulative: total };
    });
    return { pool, total };
}

function sample({ pool, total }) {
    const target = Math.random() * total;
    return pool.find((p) => p.cumulative >= target) ?? pool.at(-1);
}

function pickQuestion() {
    const weighted = buildPool();
    // A form may not re-appear within the last NO_REPEAT_WITHIN questions; resample if it does
    let pick = sample(weighted);
    for (let tries = 0; game.recentKeys.includes(pick.key) && tries < 100; tries++) pick = sample(weighted);
    game.recentKeys = [pick.key, ...game.recentKeys].slice(0, NO_REPEAT_WITHIN);
    return makeQuestion(pick.verb, pick.tense, pick.person);
}

function record(question, isError, elapsedMs) {
    const key = statKey(question);
    const entry = state.stats[key] ?? [0, 0, 0, EMA_INITIAL];
    const ema = emaAccuracy(entry);
    const alpha = entry[0] < EMA_WARMUP_UPDATES ? EMA_ALPHA_WARMUP : EMA_ALPHA;
    entry[0] += 1;
    entry[1] += isError ? 1 : 0;
    entry[2] += Math.round(elapsedMs);
    entry[3] = ema + alpha * ((isError ? 0 : 1) - ema);
    state.stats[key] = entry;
    save();
}

/* Game loop */

function newSession() {
    return { lives: START_LIVES, score: 0, answered: 0, correct: 0, streak: 0 };
}

const isTyping = () => state.settings.input === 'typing';

// High scores are kept per tense selection, time limit and input method so runs are comparable
function highScoreKey() {
    const { tense, limit, input } = state.settings;
    return `${tense}-${limit}-${input}`;
}

// Harder forms (low accuracy) and faster answers are worth more
function reward(accuracy, seconds) {
    return (100 * (1 - 0.5 * accuracy)) / (1 + 0.25 * seconds);
}

function startGame() {
    document.activeElement?.blur();
    clearTimeout(game.timeoutId);
    session = newSession();
    renderSession();
    btnStart.textContent = 'Stop';
    nextQuestion();
}

function clearBoard() {
    clearTimeout(game.timeoutId);
    resetTimer();
    for (const btn of optionButtons) {
        btn.querySelector('.option-value').textContent = '';
        btn.className = 'option';
    }
    typedInput.value = '';
    typedInput.className = '';
    typedInput.disabled = true;
    btnStart.textContent = 'Start';
}

function stopGame() {
    clearBoard();
    game.phase = 'idle';
    promptEl.textContent = 'Press Space to start';
    feedbackEl.innerHTML = '&nbsp;';
}

function gameOver() {
    clearBoard();
    game.phase = 'over';
    const key = highScoreKey();
    const previous = state.highScores[key] ?? 0;
    const isRecord = session.score > previous;
    if (isRecord) {
        state.highScores[key] = session.score;
        save();
    }
    promptEl.innerHTML = `
        <div class="game-over">
            <span class="game-over-title">💀 Game over</span>
            <span>Score <strong>${session.score}</strong></span>
            <span class="muted">High score <strong>${Math.max(previous, session.score)}</strong></span>
        </div>`;
    feedbackEl.textContent = isRecord ? '🏆 New high score!' : 'Press Space to play again';
    feedbackEl.dataset.tone = isRecord ? 'good' : '';
    renderSession();
}

function resetTimer() {
    timerFill.style.transition = 'none';
    timerFill.style.width = '100%';
    timerFill.classList.remove('urgent');
}

function renderPrompt({ verb, tense, person }) {
    promptEl.innerHTML = `
        <div class="question">
            <span class="question-tense">${TENSES[tense].name}</span>
            <span lang="pt-BR">${verb}</span>
            <span class="question-person" lang="pt-BR">${person} …</span>
        </div>`;
}

function nextQuestion() {
    const question = pickQuestion();
    game.question = question;
    game.phase = 'question';
    renderPrompt(question);
    feedbackEl.innerHTML = '&nbsp;';
    optionButtons.forEach((btn, i) => {
        btn.className = 'option';
        btn.querySelector('.option-value').textContent = question.options[i];
    });
    if (isTyping()) {
        typedInput.value = '';
        typedInput.className = '';
        typedInput.disabled = false;
        typedInput.focus();
    }

    const limitMs = state.settings.limit * 1000;
    resetTimer();
    void timerFill.offsetWidth; // restart the CSS transition
    timerFill.style.transition = `width ${limitMs}ms linear`;
    timerFill.style.width = '0%';

    game.startedAt = performance.now();
    game.timeoutId = setTimeout(() => answer(null), limitMs);
}

// response is an option index (multiple choice), the typed text (text input), or null on timeout
function answer(response) {
    if (game.phase !== 'question') return;
    clearTimeout(game.timeoutId);
    game.phase = 'feedback';

    const question = game.question;
    const limitMs = state.settings.limit * 1000;
    const elapsed = Math.min(performance.now() - game.startedAt, limitMs);
    const timedOut = response === null || elapsed >= limitMs;
    const isCorrect =
        !timedOut &&
        (isTyping()
            ? checkTypedAnswer(response, question.answer)
            : response === question.correctIndex);

    const width = getComputedStyle(timerFill).width;
    timerFill.style.transition = 'none';
    timerFill.style.width = width;

    // Reward uses the form's accuracy before this answer updates it
    const points = Math.round(reward(emaAccuracy(state.stats[statKey(question)]), elapsed / 1000));
    record(question, !isCorrect, elapsed);
    session.answered += 1;
    if (isCorrect) {
        session.correct += 1;
        session.streak += 1;
        session.score += points;
    } else {
        session.streak = 0;
        session.lives -= 1;
    }

    if (isTyping()) {
        typedInput.disabled = true;
        typedInput.className = isCorrect ? 'correct' : 'wrong';
    } else {
        optionButtons[question.correctIndex].classList.add('correct');
        if (response !== null && !isCorrect) optionButtons[response].classList.add('wrong');
    }
    const solution = `${question.person} ${question.answer}`;
    if (isCorrect) {
        feedbackEl.textContent = `✓ ${solution} · +${points} · ${(elapsed / 1000).toFixed(2)} s`;
    } else if (timedOut) {
        feedbackEl.textContent = `⏱ Too slow! ${solution}`;
    } else if (isTyping()) {
        feedbackEl.textContent = `✗ You typed ${response.trim()} · ${solution}`;
    } else {
        feedbackEl.textContent = `✗ ${solution}`;
    }
    feedbackEl.dataset.tone = isCorrect ? 'good' : 'bad';

    renderSession();
    renderResults();
    const next = session.lives > 0 ? nextQuestion : gameOver;
    game.timeoutId = setTimeout(next, isCorrect ? FEEDBACK_MS.correct : FEEDBACK_MS.wrong);
}

function renderSession() {
    slot('hearts').textContent = '❤️'.repeat(session.lives) + '🖤'.repeat(START_LIVES - session.lives);
    slot('score').textContent = session.score;
    slot('streak').textContent = session.streak;
    slot('high-score').textContent = state.highScores[highScoreKey()] ?? 0;
}

/* Results */

function renderResults() {
    const cells = allForms()
        .filter((form) => state.stats[statKey(form)])
        .map((form) => {
            const [attempts, errors, totalMs] = state.stats[statKey(form)];
            return { ...form, attempts, errors, totalMs };
        });
    const sum = (field) => cells.reduce((acc, c) => acc + c[field], 0);
    const attempts = sum('attempts');
    const formCount = VERBS.length * TENSE_IDS.length * PERSONS.length;

    slot('accuracy').textContent = attempts ? `${Math.round((100 * (attempts - sum('errors'))) / attempts)}%` : '–';
    slot('attempts').textContent = attempts;
    slot('coverage').textContent = `${Math.round((100 * cells.length) / formCount)}%`;
    slot('avg-time').textContent = attempts ? `${(sum('totalMs') / attempts / 1000).toFixed(2)} s` : '–';

    const worst = cells
        .filter((c) => c.errors > 0)
        .sort((x, y) => y.errors / y.attempts - x.errors / x.attempts || y.errors - x.errors)
        .slice(0, 5);
    worstList.innerHTML = '';
    if (!worst.length) {
        worstList.innerHTML = '<li class="muted">No errors yet 🎉</li>';
    }
    for (const c of worst) {
        const li = document.createElement('li');
        const rate = Math.round((100 * c.errors) / c.attempts);
        li.innerHTML = `<strong>${c.person} ${conjugate(c)}</strong><span class="muted">${c.verb}, ${TENSES[c.tense].name.toLowerCase()}</span><span>${rate}% errors</span><span class="muted">${c.errors} / ${c.attempts}</span>`;
        worstList.append(li);
    }

    drawHeatmap();
}

function hexToRgb(hex) {
    const v = parseInt(hex.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
const RAMP_RGB = RAMP.map(hexToRgb);

function accuracyColor(accuracy) {
    const pos = accuracy * (RAMP_RGB.length - 1);
    const i = Math.min(Math.floor(pos), RAMP_RGB.length - 2);
    const t = pos - i;
    const [r, g, b] = RAMP_RGB[i].map((c, k) => Math.round(c + (RAMP_RGB[i + 1][k] - c) * t));
    return `rgb(${r}, ${g}, ${b})`;
}

// Rows are verbs. Columns are tenses, each split into one cell per person
function heatmapGeometry() {
    const width = Math.min(canvas.parentElement.clientWidth, 640);
    const left = 64;
    const top = 22;
    const tenseGap = 4;
    const rowHeight = 22;
    const tenseWidth = (width - left) / TENSE_IDS.length;
    const cellWidth = (tenseWidth - tenseGap) / PERSONS.length;
    return { width, height: top + rowHeight * VERBS.length, left, top, rowHeight, tenseWidth, cellWidth };
}

function drawHeatmap() {
    const { width, height, left, top, rowHeight, tenseWidth, cellWidth } = heatmapGeometry();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const form of allForms()) {
        const entry = state.stats[statKey(form)];
        const x = left + TENSE_IDS.indexOf(form.tense) * tenseWidth + PERSONS.indexOf(form.person) * cellWidth;
        const y = top + VERBS.indexOf(form.verb) * rowHeight;
        ctx.fillStyle = entry ? accuracyColor((entry[0] - entry[1]) / entry[0]) : UNTRIED;
        ctx.fillRect(x + 0.5, y + 1, cellWidth - 1, rowHeight - 2);
        if (hoverCell && statKey(hoverCell) === statKey(form)) {
            ctx.strokeStyle = '#111';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 1, y + 1, cellWidth - 2, rowHeight - 2);
        }
    }

    ctx.fillStyle = '#444';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.font = '12px sans-serif';
    VERBS.forEach((verb, i) => ctx.fillText(verb, left - 6, top + (i + 0.5) * rowHeight));
    ctx.textAlign = 'center';
    ctx.font = `${tenseWidth < 45 ? 9 : 11}px sans-serif`;
    TENSE_IDS.forEach((tense, i) =>
        ctx.fillText(TENSES[tense].short, left + (i + 0.5) * tenseWidth - 2, top / 2, tenseWidth - 2),
    );
}

function cellAt(event) {
    const { left, top, rowHeight, tenseWidth, cellWidth } = heatmapGeometry();
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left - left;
    const tenseIndex = Math.floor(x / tenseWidth);
    const verb = VERBS[Math.floor((event.clientY - rect.top - top) / rowHeight)];
    const tense = TENSE_IDS[tenseIndex];
    const person = PERSONS[Math.floor((x - tenseIndex * tenseWidth) / cellWidth)];
    return verb && tense && person ? { verb, tense, person } : null;
}

canvas.addEventListener('mousemove', (event) => {
    const hit = cellAt(event);
    if (!hit) {
        canvas.dispatchEvent(new Event('mouseleave'));
        return;
    }
    const entry = state.stats[statKey(hit)];
    const title = `<strong>${hit.person} ${conjugate(hit)}</strong><br>${hit.verb}, ${TENSES[hit.tense].name.toLowerCase()}`;
    tooltip.innerHTML = entry
        ? `${title}<br>${entry[0] - entry[1]} / ${entry[0]} correct (${Math.round((100 * (entry[0] - entry[1])) / entry[0])}%)<br>recent accuracy (EMA) ${Math.round(100 * emaAccuracy(entry))}%<br>avg ${(entry[2] / entry[0] / 1000).toFixed(2)} s`
        : `${title}<br><span class="muted">not tried yet</span>`;
    tooltip.hidden = false;
    const wrapRect = canvas.parentElement.getBoundingClientRect();
    const x = event.clientX - wrapRect.left;
    const y = event.clientY - wrapRect.top;
    const flip = x > wrapRect.width / 2;
    tooltip.style.left = `${flip ? x - tooltip.offsetWidth - 12 : x + 12}px`;
    tooltip.style.top = `${y + 12}px`;
    if (!hoverCell || statKey(hoverCell) !== statKey(hit)) {
        hoverCell = hit;
        drawHeatmap();
    }
});

canvas.addEventListener('mouseleave', () => {
    tooltip.hidden = true;
    if (hoverCell) {
        hoverCell = null;
        drawHeatmap();
    }
});

/* Wiring */

function applySettings() {
    tenseSelect.value = state.settings.tense;
    limitSelect.value = state.settings.limit;
    inputSelect.value = state.settings.input;
    gameSection.dataset.input = state.settings.input;
}

function onSettingChange(key, parse = (v) => v) {
    return (event) => {
        state.settings[key] = parse(event.target.value);
        applySettings();
        save();
        if (game.phase !== 'idle') stopGame();
        renderSession();
        renderResults();
    };
}

tenseSelect.addEventListener('change', onSettingChange('tense'));
limitSelect.addEventListener('change', onSettingChange('limit', Number));
inputSelect.addEventListener('change', onSettingChange('input'));

const isPlaying = () => game.phase === 'question' || game.phase === 'feedback';

btnStart.addEventListener('click', () => (isPlaying() ? stopGame() : startGame()));
optionButtons.forEach((btn, i) =>
    btn.addEventListener('click', () => {
        btn.blur();
        answer(i);
    }),
);

typedForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (typedInput.value.trim()) answer(typedInput.value);
});

btnReset.addEventListener('click', () => {
    if (!confirm('Reset all conjugation statistics?')) return;
    state.stats = {};
    save();
    renderResults();
});

document.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (!isPlaying()) {
        if (event.key === ' ' && event.target === document.body) {
            event.preventDefault();
            startGame();
        }
        return;
    }
    if (event.key === 'Escape') {
        stopGame();
        return;
    }
    if (!isTyping() && event.key in KEY_TO_INDEX) {
        event.preventDefault();
        answer(KEY_TO_INDEX[event.key]);
    }
});

window.addEventListener('resize', drawHeatmap);

for (const [id, { name }] of Object.entries(TENSES)) tenseSelect.add(new Option(name, id));
applySettings();
renderSession();
renderResults();
