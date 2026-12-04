"use strict";

// ===== Механіки =====
// 1. Предмети: батареї 🔋 лагодять корпус, енергоячейки ⚡ заряджають EMP
// 2. Автощит: сам приймає удари, поки є заряд; заряджається, якщо 3 с не отримувати шкоди (player.js)
// 3. EMP-вибух: клавіша E, коли заряд 100% — знищує всіх ворогів на екрані, босу — сильна шкода.
//    Заряд копичиться сам (~хвилина), швидше — за збитих ворогів і енергоячейки ⚡
// 4. Кристали 💎 — за збитих ворогів, на покращення в Ангарі (upgrades.js)
// 5. Маневр: стрілки або WASD — корабель ухиляється від астероїдів і плазми
// + Постріли ворогів можна збивати лазером

const EMP_FULL = 100;                 // заряд, потрібний для EMP
const CHARGE_REGEN = EMP_FULL / 60;   // сам по собі — повний за ~60 с
const CHARGE_PER_KILL = 4;            // за кожного збитого ворога
const CHARGE_PER_BOSS = 20;           // за боса
const CHARGE_PER_CELL = 25;           // за енергоячейку ⚡
let pickupTimer = 3;
let empBurst = false;                 // вороги, знищені самим EMP, заряду не дають

function addCharge(amount) {
    amount *= perkChargeMult(); // перк «Конденсатор» (perks.js)
    state.charge = Math.min(EMP_FULL, state.charge + amount);
}

observer.subscribe("enemyDestroyed", function (e) {
    if (e.kind === "enemy" && !empBurst) {
        addCharge(e.type === "boss" ? CHARGE_PER_BOSS : CHARGE_PER_KILL);
    }
});

function spawnPickup() {
    let type = Math.random() < 0.55 ? "charge" : "cell";
    if (state.hull >= state.maxHull) {
        type = "charge";
    }
    let p = {
        kind: "pickup",
        type: type,
        x: ship.x + rand(-0.9, 0.9),
        y: ship.y + rand(-0.5, 0.2),
        z: 8,
        vz: -1.7,
        r: 0.16,
        t: 0,
        flash: 0,
        dead: false
    };
    let src = type === "cell" ? "img/items/battery.webp" : "img/items/charge.svg";
    let html = '<div class="item-glow"></div>' + imgHtml(src);
    createEntityElement(p, type, html);
    entities.push(p);
    observer.emit("pickupSpawned", p);
}

function updatePickup(p, dt) {
    p.t += dt;
    p.z += p.vz * dt;
    if (p.z < 0.6) {
        p.dead = true; // пролетів повз — не встиг
    }
}

function collectPickup(p) {
    p.dead = true;
    let pos = project(p.x, p.y, p.z);
    if (p.type === "cell") {
        state.hull = Math.min(state.maxHull, state.hull + 20);
        sparks(pos.x, pos.y, "#4dff9a", 25);
        popup(pos.x, pos.y, "+20 корпус", "#4dff9a");
        observer.emit("hullChanged", state.hull);
    } else {
        addCharge(CHARGE_PER_CELL);
        sparks(pos.x, pos.y, "#ffe27a", 25);
        popup(pos.x, pos.y, "+" + CHARGE_PER_CELL + "% ⚡", "#ffe27a");
    }
    observer.emit("itemPicked", p.type);
}

function useEmp() {
    if (!gameRunning || paused || state.charge < EMP_FULL) {
        return;
    }
    state.charge = 0;
    empBurst = true;
    flashWhite();
    addShake(12);
    shockwave(W / 2, H * 0.45, W * 0.7, "#6df2ff");
    shockwave(W / 2, H * 0.45, W * 0.45, "#ffffff");

    for (let i = 0; i < entities.length; i += 1) {
        let e = entities[i];
        if (e.dead || e.kind === "pickup") {
            continue;
        }
        if (e.type === "boss") {
            damageEnemy(e, 15);
        } else {
            destroyEnemy(e);
        }
    }
    empBurst = false;
    observer.emit("empUsed");
}

function updateMechanics(dt) {
    addCharge(CHARGE_REGEN * dt); // заряд EMP копичиться сам
    pickupTimer -= dt;
    if (pickupTimer <= 0 && levelPhase !== "warp") {
        spawnPickup();
        pickupTimer = rand(3.5, 5.5) / perkPickupMult(); // перк «Магніт»
    }
}

// ===== Клавіатура =====

// які клавіші руху зараз натиснуті
let keys = { left: false, right: false, up: false, down: false };

// стрілки і WASD -> напрямок; повертає назву або null
function moveKey(code) {
    if (code === "ArrowLeft" || code === "KeyA") {
        return "left";
    }
    if (code === "ArrowRight" || code === "KeyD") {
        return "right";
    }
    if (code === "ArrowUp" || code === "KeyW") {
        return "up";
    }
    if (code === "ArrowDown" || code === "KeyS") {
        return "down";
    }
    return null;
}

document.addEventListener("keydown", function (event) {
    let dir = moveKey(event.code);
    if (dir !== null) {
        event.preventDefault();
        keys[dir] = true;
        if (gameRunning && !paused) {
            hintDone("dodge"); // гравець уміє маневрувати (hints.js)
        }
    }
    if (event.code === "KeyE") {
        useEmp();
    }
    if (event.code === "KeyM") {
        toggleMusic();
    }
    if (event.code === "KeyP" || event.code === "Escape") {
        if (settingsOpen()) {
            closeSettings(); // спершу закрити налаштування (settings.js), а не знімати паузу під ними
        } else {
            togglePause();
        }
    }
});

document.addEventListener("keyup", function (event) {
    let dir = moveKey(event.code);
    if (dir !== null) {
        keys[dir] = false;
    }
});

// якщо вікно втратило фокус — рух вимикається
window.addEventListener("blur", function () {
    keys.left = false;
    keys.right = false;
    keys.up = false;
    keys.down = false;
});
