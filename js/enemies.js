"use strict";

// ===== Вороги: астероїди, тарілки НЛО, винищувачі, материнський корабель (бос) =====
// Кожен об'єкт живе в 3D: x, y — зміщення, z — відстань від нас (чим менше, тим ближче).
// На сторінці кожен об'єкт — це div з картинкою, який JS пересуває і збільшує, коли він наближається.

let entities = []; // вороги, їхні постріли і предмети — все в одному масиві
let boss = null;
let worldLayer = document.getElementById("world");

const ENEMY_TYPES = {
    asteroid: { hp: 2, r: 0.32, score: 50 },
    ufo: { hp: 4, r: 0.45, score: 120 },
    fighter: { hp: 3, r: 0.4, score: 150 },
    boss: { hp: 55, r: 1.6, score: 2500 }
};

// Картинки ворогів (папка img/enemies)
const ENEMY_IMAGES = {
    ufo: "img/enemies/ufo.webp",
    fighter: "img/enemies/fighter.webp",
    boss: "img/enemies/boss.webp",
    asteroid: ["img/enemies/asteroid-1.webp", "img/enemies/asteroid-2.webp", "img/enemies/asteroid-3.webp"]
};

function imgHtml(src) {
    return '<img src="' + src + '" alt="" draggable="false">';
}

function enemyCount() {
    let count = 0;
    for (let i = 0; i < entities.length; i += 1) {
        if (entities[i].kind === "enemy" && !entities[i].dead) {
            count += 1;
        }
    }
    return count;
}

// випадковий тип ворога за "вагами" рівня
function randomEnemyType() {
    let weights = currentLevel().spawn;
    let roll = Math.random();
    if (roll < weights.asteroid) {
        return "asteroid";
    }
    if (roll < weights.asteroid + weights.ufo) {
        return "ufo";
    }
    return "fighter";
}

// створює div для об'єкта і додає його на сторінку
function createEntityElement(e, bodyClass, html) {
    let el = document.createElement("div");
    el.className = "entity";
    el.innerHTML = '<div class="body ' + bodyClass + '">' + html + '</div><div class="hp"><div class="hp-fill"></div></div>';
    worldLayer.append(el);
    e.el = el;
    e.body = el.querySelector(".body");
    e.hpFill = el.querySelector(".hp-fill");
}

// випадкова з трьох картинок астероїда
function randomAsteroidImage() {
    let list = ENEMY_IMAGES.asteroid;
    return list[Math.floor(Math.random() * list.length)];
}

function spawnEnemy(type) {
    let info = ENEMY_TYPES[type];
    let diff = difficulty();
    let e = {
        kind: "enemy",
        type: type,
        x: 0,
        y: 0,
        z: rand(9, 11),
        r: info.r,
        // бос міцнішає повільніше (+25% за сектор), інакше рівень з босом тягнувся б хвилину і більше
        hp: Math.round(info.hp * (type === "boss" ? 1 + (state.loop - 1) * 0.25 : diff)),
        maxHp: 0,
        t: 0,
        flash: 0,
        rot: rand(0, 360),
        rotSpeed: rand(-80, 80),
        fireTimer: rand(1.5, 3),
        dead: false
    };

    if (type === "asteroid") {
        e.r = rand(0.22, 0.42);
        e.hp = Math.max(1, Math.round(e.r * 6 * diff));
        e.x = rand(-0.75, 0.75);
        e.y = rand(-0.45, 0.3);
        e.vz = -rand(1.8, 2.7) * (0.8 + diff * 0.2);
        createEntityElement(e, "asteroid", imgHtml(randomAsteroidImage()));
    } else {
        // НЛО, винищувач і бос прилітають і "зависають" перед нами
        e.baseX = rand(-1.5, 1.5);
        e.baseY = rand(-0.6, 0.05);
        e.phase = rand(0, 6.28);
        if (type === "ufo") {
            e.hoverZ = rand(2.6, 3.4);
            e.amp = rand(0.4, 0.9);
            e.speed = rand(0.6, 1.1);
            createEntityElement(e, "ufo", imgHtml(ENEMY_IMAGES.ufo));
        }
        if (type === "fighter") {
            e.hoverZ = rand(2, 2.7);
            e.amp = rand(0.8, 1.3);
            e.speed = rand(1.3, 2);
            e.fireTimer = rand(1, 2);
            createEntityElement(e, "fighter", imgHtml(ENEMY_IMAGES.fighter));
        }
        if (type === "boss") {
            e.z = 16;
            e.baseX = 0;
            e.baseY = -0.45;
            e.hoverZ = 4.4;
            e.amp = 1.2;
            e.speed = 0.35;
            e.fireTimer = 2;
            createEntityElement(e, "boss", '<div class="aura"></div>' + imgHtml(ENEMY_IMAGES.boss));
            boss = e;
        }
    }
    e.hp = Math.max(1, Math.round(e.hp * diffMode().hp)); // режим складності (settings.js)
    e.maxHp = e.hp;
    entities.push(e);
    return e;
}

// ворог стріляє плазмою в бік гравця
function enemyFire(e, offsetX) {
    let speed = 3.2 + state.loop * 0.3;
    // цілиться туди, де корабель зараз (якщо відлетіти — промахнеться)
    let tx = ship.x + rand(-0.3, 0.3);
    let ty = ship.y + rand(-0.15, 0.25);
    let startX = e.x + (offsetX || 0);
    let time = (e.z - 0.3) / speed;
    let color = e.type === "fighter" ? "#7dff9a" : (e.type === "boss" ? "#ff8a00" : "#ff3b8a");
    let shot = {
        kind: "shot",
        type: "shot",
        x: startX,
        y: e.y,
        z: e.z - 0.1,
        vx: (tx - startX) / time,
        vy: (ty - e.y) / time,
        vz: -speed,
        r: 0.07,
        hp: 1,
        maxHp: 1,
        flash: 0,
        color: color,
        dead: false
    };
    createEntityElement(shot, "shot", '<div class="plasma" style="--c: ' + color + '"></div>');
    entities.push(shot);
    observer.emit("enemyFired", e);
}

function updateEnemy(e, dt) {
    e.t += dt;
    e.flash = Math.max(0, e.flash - dt);
    e.rot += e.rotSpeed * dt;

    if (e.type === "asteroid") {
        e.z += e.vz * dt;
        if (e.z < 0.35) {
            e.dead = true;
            // летить прямо в корабель? (можна ухилитися маневром)
            if (hitsShip(e.x, e.y, 0.6, 0.45)) {
                let p = project(e.x, e.y, 0.5);
                explosion(p.x, p.y, H * 0.12, ["#ffb02e", "#ff5b2e", "#fff2b0"]);
                playerDamage(14 * damageScale());
            }
        }
        return;
    }

    // підліт
    if (e.z > e.hoverZ) {
        e.z -= (e.type === "boss" ? 2.5 : 4) * dt;
        if (e.z < e.hoverZ) {
            e.z = e.hoverZ;
        }
    }

    // рух у сторони (синусоїда)
    e.x = e.baseX + Math.sin(e.t * e.speed + e.phase) * e.amp;
    e.y = e.baseY + Math.sin(e.t * e.speed * 1.7) * 0.12;

    // не виходити за межі екрана
    let F = focal();
    let maxX = e.z * (W / 2) / F * 0.82;
    let minY = -e.z * (H * 0.3) / F;
    let maxY = e.z * (H * 0.18) / F;
    e.x = Math.max(ship.x - maxX, Math.min(ship.x + maxX, e.x));
    e.y = Math.max(ship.y + minY, Math.min(ship.y + maxY, e.y));

    // стрільба, коли вже завис
    if (e.z <= e.hoverZ + 0.01) {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
            let diff = difficulty();
            if (e.type === "ufo") {
                enemyFire(e);
                e.fireTimer = rand(2.0, 3.0) / (diff * diffMode().fire); // трохи частіше, щоб і в 1-му секторі було цікаво
            }
            if (e.type === "fighter") {
                enemyFire(e);
                e.fireTimer = rand(1.2, 2.0) / (diff * diffMode().fire);
            }
            if (e.type === "boss") {
                enemyFire(e, -0.6);
                enemyFire(e, 0);
                enemyFire(e, 0.6);
                e.fireTimer = rand(1.6, 2.2) / (diff * diffMode().fire);
            }
        }
    }
}

function updateShot(s, dt) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    if (s.z < 0.3) {
        s.dead = true;
        if (hitsShip(s.x, s.y, 0.35, 0.3)) {
            playerDamage(8 * damageScale());
        } else {
            observer.emit("shotDodged"); // ухилився!
        }
    }
}

// ===== Відображення: ставимо div у потрібне місце екрана =====

function drawEntity(e) {
    let p = project(e.x, e.y, e.z);
    let size = Math.max(4, e.r * p.s);   // радіус у пікселях
    let scale = size / 100;              // div має радіус 100px

    let angle = 0;
    if (e.type === "asteroid") {
        angle = e.rot;
    }
    if (e.type === "fighter") {
        angle = Math.cos(e.t * e.speed + e.phase) * 20; // нахил у поворотах
    }

    e.el.style.transform = "translate(" + p.x + "px, " + p.y + "px) scale(" + scale + ")";
    e.body.style.transform = "rotate(" + angle + "deg)"; // крутиться лише картинка, а не смужка життя
    e.el.style.zIndex = Math.round(2000 - e.z * 100);         // ближчі — поверх далеких
    e.el.style.opacity = Math.max(0, Math.min(1, (12 - e.z) / 3)); // плавна поява

    // білий спалах при влучанні
    e.el.classList.toggle("hit", e.flash > 0);

    // смужка життя
    if (e.kind === "enemy" && e.type !== "boss" && e.hp < e.maxHp) {
        e.el.classList.add("damaged");
        e.hpFill.style.transform = "scaleX(" + Math.max(0, e.hp / e.maxHp) + ")";
    }
}
