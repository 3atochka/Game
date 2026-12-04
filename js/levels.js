"use strict";

// ===== Рівні, космос і зоряне небо =====
// 3 рівні йдуть по колу. Після "Флоту прибульців" — гіперстрибок
// знову на "Орбіту Землі", але сектор +1 і вороги сильніші.

let levels = [
    {
        name: "Орбіта Землі",
        accent: "#49e6ff",
        goal: 12,
        spawnEvery: 1.7,
        spawn: { asteroid: 0.35, ufo: 0.5, fighter: 0.15 },
        boss: false
    },
    {
        name: "Астероїдне поле",
        accent: "#ffb02e",
        goal: 16,
        spawnEvery: 1.05,
        spawn: { asteroid: 0.7, ufo: 0.15, fighter: 0.15 },
        boss: false
    },
    {
        name: "Флот прибульців",
        accent: "#7dff9a",
        goal: 14,
        spawnEvery: 1.3,
        spawn: { asteroid: 0.1, ufo: 0.45, fighter: 0.45 },
        boss: true
    }
];

function currentLevel() {
    return levels[state.levelIndex];
}

// складність росте з кожним сектором
// Шкода ворогів росте повільніше за решту складності (+20% за сектор):
// інакше з кожним сектором вороги б'ють сильніше І частіше, і гра впирається в "стіну"
function damageScale() {
    return 1 + (state.loop - 1) * 0.2;
}

function difficulty() {
    return 1 + (state.loop - 1) * 0.35;
}

function rand(a, b) {
    return a + Math.random() * (b - a);
}

// Вигляд рівня (кольори неба, туманностей, планета) задає CSS.
// JS лише каже, який рівень зараз: <div id="game" data-level="1">
function applyLevelLook() {
    document.getElementById("game").dataset.level = state.levelIndex;
}

// ===== Далекі зорі, що мерехтять =====

// на телефоні зір удвічі менше — слабкому процесору легше (isTouch — у touch.js)
function createFarStars() {
    let box = document.getElementById("farStars");
    let count = isTouch ? 110 : 220;
    for (let i = 0; i < count; i += 1) {
        let star = document.createElement("div");
        star.className = "far-star";
        let size = Math.random() < 0.9 ? rand(1, 2) : rand(2, 3.5);
        star.style.width = size + "px";
        star.style.height = size + "px";
        star.style.left = rand(0, 100) + "%";
        star.style.top = rand(0, 100) + "%";
        star.style.animationDelay = rand(-3, 0) + "s";
        star.style.animationDuration = rand(1.5, 4) + "s";
        box.append(star);
    }
}

// ===== Зорі, що летять назустріч (відчуття польоту) =====

let stars = [];
let starSpeed = 2.2;

function createStars() {
    let box = document.getElementById("stars");
    let count = isTouch ? 70 : 140;
    for (let i = 0; i < count; i += 1) {
        let el = document.createElement("div");
        el.className = "star";
        box.append(el);
        stars.push({ x: rand(-3, 3), y: rand(-2, 2), z: rand(0.2, 8), el: el });
    }
}

function updateStars(dt) {
    for (let i = 0; i < stars.length; i += 1) {
        let s = stars[i];
        s.z -= starSpeed * dt;
        if (s.z < 0.1) {
            s.x = rand(-3, 3);
            s.y = rand(-2, 2);
            s.z = 8;
        }
    }
}

function drawStars() {
    for (let i = 0; i < stars.length; i += 1) {
        let s = stars[i];
        let head = project(s.x, s.y, s.z);
        // хвіст: довший при гіперстрибку
        let tail = project(s.x, s.y, s.z + 0.05 + starSpeed * 0.012);
        let dx = head.x - tail.x;
        let dy = head.y - tail.y;
        let length = Math.sqrt(dx * dx + dy * dy) + 1;
        let angle = Math.atan2(dy, dx) * 180 / Math.PI;

        // зоря має фіксований розмір 100x2px (CSS); довжину й товщину задає scale —
        // так браузер не перераховує розкладку сторінки щокадру
        let thickness = Math.max(1, 2.4 / s.z) / 2;
        s.el.style.opacity = Math.min(1, (8 - s.z) / 4);
        s.el.style.transform = "translate(" + tail.x + "px, " + tail.y + "px) rotate(" + angle + "deg) scale(" + (length / 100) + ", " + thickness + ")";
    }
}
