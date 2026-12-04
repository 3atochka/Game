"use strict";

// ===== Гравець: постріли, корпус (життя), щит, кабіна від першої особи =====

let fireCooldown = 0;
// ----- Автощит -----
// Щит працює сам: приймає удари, поки є заряд; корпус страждає, лише коли щит пробито.
// Якщо SHIELD_DELAY секунд не отримувати шкоди — щит заряджається (повністю за ~6 с).
const SHIELD_ABSORB = 4;           // скільки заряду щита коштує 1 одиниця шкоди (плазма — ~3 удари)
const SHIELD_DELAY = 3;            // с без шкоди, після яких починається заряджання
const SHIELD_RECHARGE = 100 / 6;   // заряду за секунду
let shieldCooldown = 0;
let alarmTimer = 0;

let shieldEl = document.getElementById("shield");
let crosshair = document.getElementById("crosshair");
let radar = document.getElementById("radar");
let blips = [];

// коли востаннє торкались екрана (телефон): приціл показується в точці дотику і згасає
let lastTapTime = -10000;
const TAP_AIM_TIME = 800; // мс

// палець товщий за курсор: на телефоні "зона влучання" більша на стільки пікселів
const TOUCH_BONUS = 14;

// кінчики двох лазерних гармат: беремо реальне місце "спалахів" на екрані (22vw / 78vw, 64vh)
// (кабіна рухається і нахиляється, тому рахувати вручну незручно)
function cannonTips() {
    let tips = [];
    let ids = ["muzzleL", "muzzleR"];
    for (let i = 0; i < ids.length; i += 1) {
        let rect = document.getElementById(ids[i]).getBoundingClientRect();
        tips.push({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }
    return tips;
}

// знайти найближчий об'єкт під курсором
function findTarget(mx, my) {
    let best = null;
    for (let i = 0; i < entities.length; i += 1) {
        let e = entities[i];
        if (e.dead) {
            continue;
        }
        let p = project(e.x, e.y, e.z);
        let radius = e.r * p.s;
        if (e.kind === "shot") {
            radius = Math.max(18, radius * 3);
        }
        if (e.kind === "pickup") {
            radius = Math.max(22, radius * 1.6);
        }
        if (isTouch) {
            radius += TOUCH_BONUS; // isTouch — у touch.js
        }
        let dx = mx - p.x;
        let dy = my - p.y;
        if (dx * dx + dy * dy < radius * radius) {
            if (best === null || e.z < best.z) {
                best = e;
            }
        }
    }
    return best;
}

// лазерний промінь — div, повернутий від гармати до цілі
function fireLaser(x1, y1, x2, y2) {
    let dx = x2 - x1;
    let dy = y2 - y1;
    let el = spawnFx("laser", x1, y1, {});
    el.style.width = Math.sqrt(dx * dx + dy * dy) + "px";
    el.style.transform = "rotate(" + Math.atan2(dy, dx) * 180 / Math.PI + "deg)";
}

// клік мишкою — постріл
function shoot(mx, my) {
    if (!gameRunning || paused) {
        return;
    }

    let target = findTarget(mx, my);

    // предмети підбираються кліком (навіть під щитом)
    if (target && target.kind === "pickup") {
        collectPickup(target);
        return;
    }

    if (fireCooldown > 0) {
        return; // гармати ще перезаряджаються
    }
    fireCooldown = currentFireDelay() / perkFireRate(); // «Скорострільність» з Ангару і перк «Форсаж»

    // анімація гармат: віддача і спалах
    restartClass(document.getElementById("cannonL"), "fire");
    restartClass(document.getElementById("cannonR"), "fire");
    restartClass(document.getElementById("muzzleL"), "fire");
    restartClass(document.getElementById("muzzleR"), "fire");

    let tips = cannonTips();
    for (let i = 0; i < tips.length; i += 1) {
        fireLaser(tips[i].x, tips[i].y, mx, my);
    }
    observer.emit("shot");
    sparks(mx, my, currentLevel().accent, 6);

    if (target) {
        // «Урон» з Ангару × перк «Посилені заряди»; перк «Снайпер» — шанс критичного пострілу
        let damage = currentShotDamage() * perkDamage();
        if (target.kind === "enemy" && Math.random() < perkCritChance()) {
            damage *= 2.5;
            let p = project(target.x, target.y, target.z);
            popup(p.x, p.y - 20, "КРИТ!", "#ff5c8a");
        }
        damageEnemy(target, damage);
        if (target.kind === "enemy") {
            splitBeam(target, damage); // перк «Розщеплений промінь»
        }
    }
}

function damageEnemy(e, amount) {
    e.hp -= amount;
    e.flash = 0.08;
    observer.emit("enemyHit", e);
    if (e.hp <= 0) {
        destroyEnemy(e);
    }
}

function destroyEnemy(e) {
    if (e.dead) {
        return;
    }
    e.dead = true;
    let p = project(e.x, e.y, e.z);
    let size = e.r * p.s;

    if (e.kind === "shot") {
        sparks(p.x, p.y, e.color, 14);
        state.score += 10;
        observer.emit("enemyDestroyed", e);
        return;
    }

    let palettes = {
        asteroid: ["#ffb02e", "#ff7a2e", "#fff2b0"],
        ufo: ["#49e6ff", "#ffffff", "#ff3b8a"],
        fighter: ["#7dff9a", "#ffffff", "#c070ff"],
        kamikaze: ["#ff3b3b", "#ffb02e", "#ffffff"],
        bigrock: ["#ffb02e", "#ff7a2e", "#fff2b0"],
        boss: ["#ff5cd6", "#ffb02e", "#ffffff"]
    };
    explosion(p.x, p.y, size, palettes[e.type]);
    if (e.type === "boss") {
        explosion(p.x - size * 0.7, p.y, size * 0.7, palettes.boss);
        explosion(p.x + size * 0.7, p.y, size * 0.7, palettes.boss);
        flashWhite();
        addShake(25);
        removeBeam(e);
        boss = null;
    } else {
        addShake(e.type === "bigrock" ? 6 : 3);
        if (!e.fragment) {
            state.kills += 1; // уламки великого астероїда в ціль рівня не рахуються
        }
    }
    if (e.type === "bigrock" && !empBurst && !e.fragment) {
        spawnFragments(e); // розколовся! (EMP знищує його цілком; камені, кинуті босом, не розколюються)
    }

    let base = e.type === "boss" ? BOSSES[e.bossKind].score : ENEMY_TYPES[e.type].score;
    let points = (e.fragment ? 20 : base) * state.loop;
    state.score += points;
    popup(p.x, p.y - size, "+" + points, "#ffe9a8");
    observer.emit("enemyDestroyed", e);
}

// гравець отримує удар
function playerDamage(amount) {
    if (!gameRunning) {
        return;
    }
    shieldCooldown = SHIELD_DELAY; // будь-який удар відкладає заряджання щита

    // спершу удар приймає щит (якщо є заряд)
    if (state.energy > 0) {
        let absorbFactor = SHIELD_ABSORB / currentShieldPower(); // покращення «Щит» — удар забирає менше заряду
        let absorbed = Math.min(amount * absorbFactor, state.energy);
        state.energy -= absorbed;
        amount -= absorbed / absorbFactor; // те, що щит не втримав, піде в корпус
        restartClass(shieldEl, "block");
        setTimeout(function () {
            shieldEl.classList.remove("block");
        }, 150);
        if (state.energy <= 0.01) {
            state.energy = 0;
            observer.emit("shieldBroken"); // щит пробито
        } else {
            observer.emit("blocked");
        }
        if (amount < 0.5) {
            return; // щит утримав увесь удар
        }
    }

    state.hull = Math.max(0, Math.round(state.hull - amount));
    flashDanger();
    addShake(14);
    observer.emit("playerHit");
    observer.emit("hullChanged", state.hull);
    if (state.hull <= 0) {
        observer.emit("gameOver");
    }
}

function updatePlayer(dt) {
    fireCooldown = Math.max(0, fireCooldown - dt);

    // автощит: після SHIELD_DELAY секунд без шкоди — заряджається
    shieldCooldown = Math.max(0, shieldCooldown - dt);
    if (shieldCooldown === 0 && state.energy < 100) {
        state.energy = Math.min(100, state.energy + SHIELD_RECHARGE * currentShieldPower() * dt);
        if (state.energy === 100) {
            observer.emit("shieldRestored"); // щит знову повний
        }
    }

    if (isTouch) {
        updateTouch(dt); // черга по пальцю і повернення після ривка (touch.js)
    }
    updateShip(dt);

    // тривога при низькому корпусі
    if (state.hull < 30) {
        alarmTimer -= dt;
        if (alarmTimer <= 0) {
            observer.emit("lowHull");
            alarmTimer = 1.6;
        }
    }
}

// ===== Маневр корабля (стрілки або WASD) =====

let ship = { x: 0, y: 0, vx: 0, vy: 0 };

const SHIP_ACCEL = 6;    // як швидко розганяється
const SHIP_MAX = 1.5;    // найбільша швидкість
const SHIP_LIMIT_X = 1;  // наскільки далеко можна відлетіти вбік
const SHIP_TOP = -0.45;
const SHIP_BOTTOM = 0.35;

function resetShip() {
    ship.x = 0;
    ship.y = 0;
    ship.vx = 0;
    ship.vy = 0;
}

function updateShip(dt) {
    // напрямок з клавіш (keys — у mechanics.js)
    let ax = 0;
    let ay = 0;
    if (keys.left) {
        ax -= 1;
    }
    if (keys.right) {
        ax += 1;
    }
    if (keys.up) {
        ay -= 1;
    }
    if (keys.down) {
        ay += 1;
    }

    // розгін і плавне гальмування (інерція)
    ship.vx += ax * SHIP_ACCEL * dt;
    ship.vy += ay * SHIP_ACCEL * dt;
    ship.vx -= ship.vx * 3 * dt;
    ship.vy -= ship.vy * 3 * dt;
    // на телефоні ривок-ухилення швидший за звичайний маневр (touch.js)
    let maxSpeed = isTouch ? DODGE_SPEED : SHIP_MAX;
    ship.vx = Math.max(-maxSpeed, Math.min(maxSpeed, ship.vx));
    ship.vy = Math.max(-maxSpeed, Math.min(maxSpeed, ship.vy));

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // межі: далі відлетіти не можна
    if (ship.x < -SHIP_LIMIT_X || ship.x > SHIP_LIMIT_X) {
        ship.x = Math.max(-SHIP_LIMIT_X, Math.min(SHIP_LIMIT_X, ship.x));
        ship.vx = 0;
    }
    if (ship.y < SHIP_TOP || ship.y > SHIP_BOTTOM) {
        ship.y = Math.max(SHIP_TOP, Math.min(SHIP_BOTTOM, ship.y));
        ship.vy = 0;
    }
}

// чи влучає щось у корабель (астероїд або плазма долетіли до нас)
function hitsShip(x, y, width, height) {
    return Math.abs(x - ship.x) < width && Math.abs(y - ship.y) < height;
}

// ===== Відображення гравця: кабіна, приціл, радар =====

function drawPlayer() {
    // кабіна ледь хитається за мишкою, трохи відстає за інерцією і нахиляється в поворотах
    let cx = parallaxX() * 0.5 - ship.vx * W * 0.006;
    let cy = parallaxY() * 0.5 - ship.vy * H * 0.008;
    let tilt = -ship.vx * 1.2;
    document.getElementById("cockpit").style.transform =
        "translate(" + cx + "px, " + cy + "px) rotate(" + tilt + "deg)";

    // приціл: червоний над ворогом, зелений над предметом
    let target = findTarget(mouse.x, mouse.y);
    crosshair.style.transform = "translate(" + mouse.x + "px, " + mouse.y + "px)";
    crosshair.classList.toggle("lock", target !== null && target.kind !== "pickup");
    crosshair.classList.toggle("item", target !== null && target.kind === "pickup");
    // на телефоні курсора немає: приціл видно лише одразу після дотику
    crosshair.classList.toggle("faded", isTouch && performance.now() - lastTapTime > TAP_AIM_TIME);

    drawRadar();
}

// вороги на радарі — червоні точки, постріли — помаранчеві
// розмір радара міряємо лише при зміні розміру вікна (вимір щокадру змушує браузер перераховувати розкладку)
let radarW = 0;
let radarH = 0;

function measureRadar() {
    radarW = radar.clientWidth;
    radarH = radar.clientHeight;
    // наскільки стиснути круглий промінь, щоб він повторив овал радара
    radar.style.setProperty("--squash", radarW > 0 ? radarH / radarW : 0.3);
}

window.addEventListener("resize", measureRadar);

function drawRadar() {
    if (radarW === 0) {
        measureRadar();
    }
    let w = radarW;
    let h = radarH;
    let used = 0;
    for (let i = 0; i < entities.length; i += 1) {
        let e = entities[i];
        if (e.dead || e.kind === "pickup") {
            continue;
        }
        if (used >= blips.length) {
            let dot = document.createElement("div");
            radar.append(dot);
            blips.push(dot);
        }
        let dot = blips[used];
        // корабель — у центрі радара (там намальований трикутник), вороги — попереду, тобто вище;
        // чим далі ворог, тим ближче точка до краю овалу
        let u = Math.max(-1, Math.min(1, (e.x - ship.x) / 3)) * 0.9;
        let v = -Math.min(1, e.z / 12) * 0.9;
        let len = Math.sqrt(u * u + v * v);
        if (len > 0.9) {
            u = u / len * 0.9; // не виходити за овал
            v = v / len * 0.9;
        }
        let x = w / 2 + u * w / 2;
        let y = h / 2 + v * h / 2;
        let cls = e.kind === "shot" ? "blip shot" : "blip";
        if (dot.className !== cls) {
            dot.className = cls;
        }
        dot.style.transform = "translate(" + x + "px, " + y + "px)";
        if (dot.style.display !== "block") {
            dot.style.display = "block";
        }
        used += 1;
    }
    for (let i = used; i < blips.length; i += 1) {
        if (blips[i].style.display !== "none") {
            blips[i].style.display = "none";
        }
    }
}
