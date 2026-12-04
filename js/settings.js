"use strict";

// ===== Налаштування: гучність, складність, підказки, економія батареї =====
// Зберігаються в localStorage окремо від прогресу гри — діють завжди.

const SETTINGS_KEY = "starHunterSettings";

// Режими складності: множники до шкоди ворогів, частоти їхніх пострілів, міцності — і кристалів
const DIFFICULTY = {
    easy: { name: "Легко", damage: 0.6, fire: 0.75, hp: 0.85, crystals: 1, text: "Вороги б'ють слабше і стріляють рідше" },
    normal: { name: "Нормально", damage: 1, fire: 1, hp: 1, crystals: 1, text: "Як задумано" },
    hard: { name: "Складно", damage: 1.4, fire: 1.25, hp: 1.2, crystals: 1.5, text: "Вороги сильніші й лютіші · +50% 💎" }
};

let settings = {
    music: 70,          // гучність музики, %
    sfx: 80,            // гучність звуків, %
    difficulty: "normal",
    hints: true,        // підказки під час гри
    eco: false          // економія батареї: 30 кадрів/с
};

function loadSettings() {
    let saved = localStorage.getItem(SETTINGS_KEY);
    if (!saved) {
        return;
    }
    let data = JSON.parse(saved);
    for (let key in settings) {
        if (data[key] !== undefined) {
            settings[key] = data[key];
        }
    }
    if (!DIFFICULTY[settings.difficulty]) {
        settings.difficulty = "normal";
    }
}

function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function diffMode() {
    return DIFFICULTY[settings.difficulty];
}

loadSettings();

// ----- Вікно налаштувань -----

let settingsMenu = document.getElementById("settingsMenu");
let settingsFrom = null; // звідки відкрили: головне меню або пауза — туди й повертаємось

function drawSettings() {
    document.getElementById("musicVol").value = settings.music;
    document.getElementById("musicVolText").textContent = settings.music + "%";
    document.getElementById("sfxVol").value = settings.sfx;
    document.getElementById("sfxVolText").textContent = settings.sfx + "%";

    let buttons = document.querySelectorAll("#diffButtons button");
    for (let i = 0; i < buttons.length; i += 1) {
        buttons[i].classList.toggle("on", buttons[i].dataset.diff === settings.difficulty);
    }
    document.getElementById("diffText").textContent = diffMode().text;

    setToggle("hintsBtn", settings.hints);
    setToggle("ecoBtn", settings.eco);
}

function setToggle(id, on) {
    let btn = document.getElementById(id);
    btn.textContent = on ? "УВІМК" : "ВИМК";
    btn.classList.toggle("on", on);
}

function openSettings(from) {
    settingsFrom = from;
    drawSettings();
    from.classList.add("hidden");
    settingsMenu.classList.remove("hidden");
}

function closeSettings() {
    settingsMenu.classList.add("hidden");
    if (settingsFrom) {
        settingsFrom.classList.remove("hidden");
    }
    settingsFrom = null;
}

function settingsOpen() {
    return !settingsMenu.classList.contains("hidden");
}

document.getElementById("settingsBtn").onclick = function () {
    openSettings(document.getElementById("menu"));
};
document.getElementById("pauseSettingsBtn").onclick = function () {
    openSettings(document.getElementById("pauseMenu"));
};
document.getElementById("settingsBackBtn").onclick = closeSettings;

document.getElementById("musicVol").addEventListener("input", function (event) {
    settings.music = Number(event.target.value);
    document.getElementById("musicVolText").textContent = settings.music + "%";
    applyVolume();
    saveSettings();
});

document.getElementById("sfxVol").addEventListener("input", function (event) {
    settings.sfx = Number(event.target.value);
    document.getElementById("sfxVolText").textContent = settings.sfx + "%";
    applyVolume();
    saveSettings();
});
// відпустив повзунок звуків — коротке "дзинь", щоб почути гучність
document.getElementById("sfxVol").addEventListener("change", function () {
    initAudio();
    applyVolume();
    tone("sine", 880, 1320, 0.12, 0.25, 0, audio.sfx);
});

let diffButtons = document.querySelectorAll("#diffButtons button");
for (let i = 0; i < diffButtons.length; i += 1) {
    diffButtons[i].onclick = function () {
        settings.difficulty = this.dataset.diff;
        saveSettings();
        drawSettings();
    };
}

document.getElementById("hintsBtn").onclick = function () {
    settings.hints = !settings.hints;
    if (!settings.hints) {
        hideHint(); // hints.js
    }
    saveSettings();
    drawSettings();
};

document.getElementById("ecoBtn").onclick = function () {
    settings.eco = !settings.eco;
    saveSettings();
    drawSettings();
};

document.getElementById("tutorialBtn").onclick = function () {
    resetTutorial(); // hints.js
    settings.hints = true;
    saveSettings();
    drawSettings();
    this.textContent = "Навчання почнеться в наступній грі ✓";
    let btn = this;
    setTimeout(function () {
        btn.textContent = "Пройти навчання знову";
    }, 2500);
};
