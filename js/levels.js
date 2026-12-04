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
        boss: "carrier"
    },
    {
        name: "Астероїдне поле",
        accent: "#ffb02e",
        goal: 16,
        spawnEvery: 1.05,
        spawn: { asteroid: 0.55, bigrock: 0.15, ufo: 0.15, fighter: 0.15 },
        boss: "driller"
    },
    {
        name: "Флот прибульців",
        accent: "#7dff9a",
        goal: 14,
        spawnEvery: 1.3,
        spawn: { asteroid: 0.1, ufo: 0.4, fighter: 0.35, kamikaze: 0.15 },
        boss: "mother"
    }
];

function currentLevel() {
    return levels[state.levelIndex];
}

// Складність росте з кожним сектором, а після 3–4-го — дедалі швидше (квадратична добавка).
// Без цього прокачаний корабль з картками забігу летів 15+ секторів і "фармив" кристали.
// Перші сектори майже як раніше: сектор 2 — ×1.39, сектор 3 — ×1.86, сектор 6 — ×3.75
function difficulty() {
    let l = state.loop - 1;
    return 1 + 0.35 * l + 0.04 * l * l;
}

// Шкода ворогів росте повільніше за решту складності: інакше вороги б'ють сильніше
// І частіше, і гра впирається в "стіну". + множник обраного режиму складності (settings.js)
function damageScale() {
    let l = state.loop - 1;
    return (1 + 0.3 * l + 0.03 * l * l) * diffMode().damage;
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

// Зорі розкладені на 4 групи, і мерехтить уся група разом (кожна у своєму ритмі).
// Раніше кожна зоря мала власну анімацію — це 110–220 анімацій одночасно, і телефон грівся.
// На телефоні зір удвічі менше (isTouch — у touch.js)
function createFarStars() {
    let box = document.getElementById("farStars");
    let groups = [];
    for (let g = 0; g < 4; g += 1) {
        let group = document.createElement("div");
        group.className = "layer twinkle-group";
        group.style.animationDuration = (2.2 + g * 0.9) + "s";
        group.style.animationDelay = (-g * 0.8) + "s";
        box.append(group);
        groups.push(group);
    }
    let count = isTouch ? 110 : 220;
    for (let i = 0; i < count; i += 1) {
        let star = document.createElement("div");
        star.className = "far-star";
        let size = Math.random() < 0.9 ? rand(1, 2) : rand(2, 3.5);
        star.style.width = size + "px";
        star.style.height = size + "px";
        star.style.left = rand(0, 100) + "%";
        star.style.top = rand(0, 100) + "%";
        star.style.opacity = rand(0.5, 1).toFixed(2);
        groups[i % groups.length].append(star);
    }
}

// ===== Зорі, що летять назустріч (відчуття польоту) =====
// Малюються на одному полотні (canvas): це один шар замість 70–140 елементів,
// які браузеру довелося б переставляти щокадру

let stars = [];
let starSpeed = 2.2;
let starCanvas = document.createElement("canvas");
let starCtx = starCanvas.getContext("2d");
let starDpr = 1;

function resizeStarCanvas() {
    // чіткість екрана, але не більше 2 — на 3x-екранах айфона різниці для тонких ліній не видно,
    // а пікселів малювати вдвічі менше
    starDpr = Math.min(2, window.devicePixelRatio || 1);
    starCanvas.width = Math.round(W * starDpr);
    starCanvas.height = Math.round(H * starDpr);
}

function createStars() {
    starCanvas.className = "layer star-canvas";
    document.getElementById("stars").append(starCanvas);
    resizeStarCanvas();
    window.addEventListener("resize", resizeStarCanvas);
    let count = isTouch ? 70 : 140;
    for (let i = 0; i < count; i += 1) {
        stars.push({ x: rand(-3, 3), y: rand(-2, 2), z: rand(0.2, 8) });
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
    let ctx = starCtx;
    ctx.setTransform(starDpr, 0, 0, starDpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = "round";
    // при гіперстрибку зорі блакитні
    let rgb = gameEl.classList.contains("warp") ? "200, 235, 255" : "235, 245, 255";
    for (let i = 0; i < stars.length; i += 1) {
        let s = stars[i];
        let head = project(s.x, s.y, s.z);
        // хвіст: довший при гіперстрибку
        let tail = project(s.x, s.y, s.z + 0.05 + starSpeed * 0.012);
        let alpha = Math.min(1, (8 - s.z) / 4);
        if (alpha <= 0) {
            continue;
        }
        // хвіст — прозорий, голова — яскрава
        let grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
        grad.addColorStop(0, "rgba(" + rgb + ", 0)");
        grad.addColorStop(1, "rgba(" + rgb + ", " + alpha.toFixed(2) + ")");
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(1, 2.4 / s.z);
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(head.x, head.y);
        ctx.stroke();
    }
}
