"use strict";

// ===== Стан гри і збереження прогресу (localStorage) =====

const SAVE_KEY = "starHunterSave";
const BEST_KEY = "starHunterBest";

let state = {
    hull: 100,        // життя корабля
    maxHull: 100,
    energy: 100,      // енергія щита
    charge: 0,        // заряд EMP, 0..100 (кристали тепер у upgrades.js — вони зберігаються назавжди)
    score: 0,
    best: 0,
    levelIndex: 0,    // 0 — Орбіта, 1 — Астероїди, 2 — Флот прибульців
    loop: 1,          // сектор (коло): після 3-го рівня — знову 1-й, але складніше
    kills: 0,         // скільки ворогів знищено на рівні
    perks: {},        // покращення цього забігу: { id: рівень } (perks.js)
    pendingPerk: false // гру закрили, поки обирали картку — запропонувати знову
};

function hasSave() {
    return localStorage.getItem(SAVE_KEY) !== null;
}

function saveProgress() {
    if (state.hull <= 0) {
        return; // не зберігаємо знищений корабель
    }
    let data = {
        hull: state.hull,
        charge: state.charge,
        score: state.score,
        levelIndex: state.levelIndex,
        loop: state.loop,
        kills: state.kills,
        perks: state.perks,
        pendingPerk: state.pendingPerk
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

function loadProgress() {
    let saved = localStorage.getItem(SAVE_KEY);
    if (saved) {
        let data = JSON.parse(saved);
        state.hull = data.hull;
        state.charge = data.charge || 0;
        state.score = data.score;
        state.levelIndex = data.levelIndex;
        state.loop = data.loop;
        state.kills = data.kills;
        state.perks = data.perks || {};
        state.pendingPerk = data.pendingPerk || false;
    }
}

function loadBest() {
    let best = localStorage.getItem(BEST_KEY);
    if (best) {
        state.best = Number(best);
    }
}

function saveBest() {
    if (state.score > state.best) {
        state.best = state.score;
        localStorage.setItem(BEST_KEY, state.best);
    }
}

function resetProgress() {
    localStorage.removeItem(SAVE_KEY);
    state.hull = state.maxHull;
    state.energy = 100;
    state.charge = 0;
    state.score = 0;
    state.levelIndex = 0;
    state.loop = 1;
    state.kills = 0;
    state.perks = {};
    state.pendingPerk = false;
}

// Автозбереження через обсервер
observer.subscribe("enemyDestroyed", saveProgress);
observer.subscribe("itemPicked", saveProgress);
observer.subscribe("levelChanged", saveProgress);
observer.subscribe("hullChanged", saveProgress);
observer.subscribe("enemyDestroyed", saveBest);
observer.subscribe("gameOver", saveBest);

// зберігаємо лише гру, що йде (інакше з'являється порожнє «Продовжити»)
window.addEventListener("beforeunload", function () {
    if (gameRunning) {
        saveProgress();
    }
});
