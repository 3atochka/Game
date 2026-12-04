"use strict";

// ===== Звуки і музика =====
// Всі звуки синтезуються кодом (Web Audio API) — жодних файлів не потрібно.
// За бажанням їх можна замінити на mp3:  new Audio("sounds/laser.mp3").play();

let audio = {
    ctx: null,
    master: null,
    sfx: null,
    music: null,
    noiseBuffer: null,
    musicOn: true,
    step: 0,
    nextTime: 0,
    timer: null,
    sleepTimer: null
};

// Звуковий рушій, навіть коли нічого не грає, тримає ввімкненим звуковий чип телефона
// і витрачає батарею. Тому без музики (пауза, меню, програш) через 2 с ми його "присипляємо",
// а будь-який звук знову будить.
function audioWake() {
    clearTimeout(audio.sleepTimer);
    audio.sleepTimer = null;
    if (audio.ctx && audio.ctx.state === "suspended") {
        audio.ctx.resume();
    }
}

function audioSleepSoon() {
    clearTimeout(audio.sleepTimer);
    audio.sleepTimer = setTimeout(function () {
        if (audio.ctx && audio.timer === null && audio.ctx.state === "running") {
            audio.ctx.suspend();
        }
    }, 2000);
}

// Браузер дозволяє звук лише після кліку — тому викликаємо при старті гри
function initAudio() {
    if (audio.ctx) {
        audio.ctx.resume();
        return;
    }
    audio.ctx = new (window.AudioContext || window.webkitAudioContext)();

    let compressor = audio.ctx.createDynamicsCompressor();
    compressor.connect(audio.ctx.destination);

    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.8;
    audio.master.connect(compressor);

    audio.sfx = audio.ctx.createGain();
    audio.sfx.connect(audio.master);

    audio.music = audio.ctx.createGain();
    audio.music.connect(audio.master);
    applyVolume();

    // білий шум для вибухів
    let length = audio.ctx.sampleRate;
    audio.noiseBuffer = audio.ctx.createBuffer(1, length, audio.ctx.sampleRate);
    let data = audio.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
    }
}

// Тон: тип хвилі, частота від f1 до f2, тривалість, гучність, затримка, куди
function tone(type, f1, f2, dur, vol, delay, dest) {
    if (!audio.ctx) {
        return;
    }
    if (audio.timer === null) {
        audioWake();       // звук у меню (напр. покупка в Ангарі) — розбудити рушій
        audioSleepSoon();  // і знову приспати, коли звук відіграє
    }
    let t = audio.ctx.currentTime + (delay || 0);
    let osc = audio.ctx.createOscillator();
    let gain = audio.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(f1, t);
    if (f2) {
        osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(gain);
    gain.connect(dest || audio.sfx);
    osc.start(t);
    osc.stop(t + dur + 0.05);
}

// Шум через фільтр (вибухи, постріли, хай-хет)
function noise(dur, vol, filterType, f1, f2, delay, dest) {
    if (!audio.ctx) {
        return;
    }
    if (audio.timer === null) {
        audioWake();
        audioSleepSoon();
    }
    let t = audio.ctx.currentTime + (delay || 0);
    let src = audio.ctx.createBufferSource();
    let filter = audio.ctx.createBiquadFilter();
    let gain = audio.ctx.createGain();

    src.buffer = audio.noiseBuffer;
    filter.type = filterType;
    filter.frequency.setValueAtTime(f1, t);
    filter.frequency.exponentialRampToValueAtTime(f2, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest || audio.sfx);
    src.start(t);
    src.stop(t + dur + 0.05);
}

// ===== Звуки дій (підписка на події) =====

observer.subscribe("shot", function () {
    tone("square", 1500, 200, 0.12, 0.06);
    tone("sawtooth", 900, 120, 0.1, 0.04);
});

observer.subscribe("enemyHit", function () {
    noise(0.06, 0.18, "bandpass", 2600, 1200);
});

observer.subscribe("enemyDestroyed", function (enemy) {
    if (enemy.type === "shot") {
        tone("sine", 900, 300, 0.1, 0.08);
        return;
    }
    let big = enemy.type === "boss";
    noise(big ? 2 : 0.7, big ? 0.9 : 0.5, "lowpass", 3000, 60);
    tone("sine", 160, 35, big ? 1.5 : 0.5, 0.5);
});

observer.subscribe("enemyFired", function () {
    tone("sine", 700, 220, 0.18, 0.04);
});

observer.subscribe("shotDodged", function () {
    tone("sine", 500, 1200, 0.15, 0.05);
});

observer.subscribe("playerHit", function () {
    noise(0.4, 0.6, "lowpass", 1400, 60);
    tone("square", 120, 45, 0.3, 0.2);
});

observer.subscribe("blocked", function () {
    tone("triangle", 1800, 800, 0.2, 0.18);
    noise(0.15, 0.15, "highpass", 4000, 2000);
});

// камікадзе: тривожне "бі-бі"
observer.subscribe("kamikazeIncoming", function () {
    tone("square", 980, 980, 0.07, 0.07);
    tone("square", 980, 980, 0.07, 0.07, 0.13);
});

observer.subscribe("dodge", function () {
    noise(0.25, 0.25, "bandpass", 600, 2400); // "вжух" — ривок-ухилення
});

// покупка в Ангарі
observer.subscribe("upgradeBought", function () {
    tone("sine", 523, 0, 0.12, 0.12);
    tone("sine", 659, 0, 0.12, 0.12, 0.08);
    tone("sine", 1047, 0, 0.25, 0.12, 0.16);
});

// щит пробито: "тріск"
observer.subscribe("shieldBroken", function () {
    noise(0.35, 0.5, "highpass", 3000, 600);
    tone("sawtooth", 900, 120, 0.3, 0.12);
});

// щит знову повний: короткий висхідний сигнал
observer.subscribe("shieldRestored", function () {
    tone("sine", 440, 880, 0.2, 0.08);
    tone("sine", 880, 1320, 0.15, 0.06, 0.1);
});

observer.subscribe("itemPicked", function (type) {
    if (type === "cell") {
        tone("sine", 660, 0, 0.12, 0.15);
        tone("sine", 990, 0, 0.18, 0.15, 0.08);
    } else {
        tone("sine", 1320, 0, 0.1, 0.12);
        tone("sine", 1760, 0, 0.1, 0.12, 0.07);
        tone("sine", 2640, 0, 0.2, 0.12, 0.14);
    }
});

observer.subscribe("empUsed", function () {
    tone("sawtooth", 60, 1600, 0.9, 0.2);
    noise(1.2, 0.5, "lowpass", 200, 6000);
});

observer.subscribe("warpStart", function () {
    tone("sawtooth", 70, 900, 2.2, 0.12);
    noise(2.4, 0.25, "bandpass", 300, 4000);
});

observer.subscribe("bossAppeared", function () {
    tone("sawtooth", 55, 48, 2.5, 0.25);
    tone("sawtooth", 58, 50, 2.5, 0.2);
});

// промінь бура: наростаючий гул попередження, потім удар
observer.subscribe("beamWarning", function () {
    tone("sawtooth", 120, 520, 1.2, 0.1);
});
observer.subscribe("beamFired", function () {
    noise(0.5, 0.35, "lowpass", 2400, 200);
    tone("square", 90, 40, 0.4, 0.15);
});

observer.subscribe("lowHull", function () {
    tone("square", 880, 0, 0.15, 0.06);
    tone("square", 660, 0, 0.15, 0.06, 0.18);
});

observer.subscribe("gameOver", function () {
    noise(2.5, 0.9, "lowpass", 2500, 40);
    tone("sawtooth", 300, 40, 2, 0.2);
});

// ===== Фонова музика (синтвейв) =====
// У кожного рівня свої акорди (числа — півтони від ноти Ля)

let progressions = [
    [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]],   // Орбіта: Am F C G
    [[5, 8, 12], [1, 5, 8], [-4, 0, 3], [0, 4, 7]],    // Астероїди: Dm Bb F A
    [[7, 10, 14], [3, 7, 10], [5, 9, 12], [2, 6, 9]]   // Флот: Em C D B
];

function noteFreq(semitone) {
    return 110 * Math.pow(2, semitone / 12);
}

function scheduleStep(step, t) {
    if (!audio.musicOn) {
        return;
    }
    let prog = progressions[state.levelIndex];
    let bar = Math.floor(step / 16);
    let s = step % 16;
    let chord = prog[bar % prog.length];
    let delay = t - audio.ctx.currentTime;

    // бочка
    if (s === 0 || s === 8) {
        tone("sine", 150, 40, 0.3, 0.6, delay, audio.music);
    }
    // хай-хет
    if (s % 4 === 2) {
        noise(0.05, 0.08, "highpass", 8000, 6000, delay, audio.music);
    }
    // бас
    if (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14) {
        tone("sawtooth", noteFreq(chord[0] - 12), 0, 0.2, 0.12, delay, audio.music);
    }
    // арпеджіо
    let pattern = [0, 1, 2, 1];
    tone("square", noteFreq(chord[pattern[s % 4]] + 12), 0, 0.1, 0.025, delay, audio.music);
    // пед
    if (s === 0) {
        for (let i = 0; i < chord.length; i += 1) {
            tone("triangle", noteFreq(chord[i]), 0, 2, 0.03, delay, audio.music);
        }
    }
}

function startMusic() {
    if (audio.timer !== null || !audio.ctx) {
        return;
    }
    audioWake();
    let stepDur = 60 / 118 / 4;
    audio.nextTime = audio.ctx.currentTime + 0.1;
    audio.timer = setInterval(function () {
        while (audio.nextTime < audio.ctx.currentTime + 0.15) {
            scheduleStep(audio.step, audio.nextTime);
            audio.step += 1;
            audio.nextTime += stepDur;
        }
    }, 25);
}

function stopMusic() {
    clearInterval(audio.timer);
    audio.timer = null;
    audioSleepSoon();
}

function toggleMusic() {
    audio.musicOn = !audio.musicOn;
}

// гучність з Налаштувань (settings.js); 0.35 і 0.7 — "повна" гучність музики і звуків
function applyVolume() {
    if (!audio.ctx) {
        return;
    }
    audio.music.gain.value = 0.35 * settings.music / 100;
    audio.sfx.gain.value = 0.7 * settings.sfx / 100;
}

// після програшу музика вимикається (знову почнеться з новою грою)
observer.subscribe("gameOver", stopMusic);
