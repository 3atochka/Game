"use strict";

// ===== Механіки =====
// 1. Збір ресурсів: енергоелементи 🔋 лагодять корпус, кристали 💎 заряджають EMP
// 2. Енергощит: тримаєш ПРОБІЛ — блокує удари, але витрачає енергію і не дає стріляти
// 3. EMP-вибух: клавіша E (5 кристалів) — знищує всіх ворогів на екрані, босу — сильна шкода
// 4. Маневр: стрілки або WASD — корабель ухиляється від астероїдів і плазми
// + Постріли ворогів можна збивати лазером

const EMP_COST = 5;
let pickupTimer = 3;

function spawnPickup() {
    let type = Math.random() < 0.55 ? "crystal" : "cell";
    if (state.hull >= state.maxHull) {
        type = "crystal";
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
    let src = type === "cell" ? "img/items/battery.webp" : "img/items/crystal.webp";
    let html = '<div class="item-glow"></div>' + imgHtml(src);
    createEntityElement(p, type, html);
    entities.push(p);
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
        state.crystals += 1;
        sparks(pos.x, pos.y, "#6df2ff", 25);
        popup(pos.x, pos.y, "+1 💎", "#6df2ff");
    }
    observer.emit("itemPicked", p.type);
}

function useEmp() {
    if (!gameRunning || paused || state.crystals < EMP_COST) {
        return;
    }
    state.crystals -= EMP_COST;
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
    observer.emit("empUsed");
}

function updateMechanics(dt) {
    pickupTimer -= dt;
    if (pickupTimer <= 0 && levelPhase !== "warp") {
        spawnPickup();
        pickupTimer = rand(3.5, 5.5);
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
    }
    if (event.code === "Space") {
        event.preventDefault();
        spaceHeld = true;
    }
    if (event.code === "KeyE") {
        useEmp();
    }
    if (event.code === "KeyM") {
        toggleMusic();
    }
    if (event.code === "KeyP" || event.code === "Escape") {
        togglePause();
    }
});

document.addEventListener("keyup", function (event) {
    let dir = moveKey(event.code);
    if (dir !== null) {
        keys[dir] = false;
    }
    if (event.code === "Space") {
        spaceHeld = false;
    }
});

// якщо вікно втратило фокус — щит і рух вимикаються
window.addEventListener("blur", function () {
    spaceHeld = false;
    keys.left = false;
    keys.right = false;
    keys.up = false;
    keys.down = false;
});
