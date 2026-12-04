"use strict";

// ===== Вороги: астероїди, тарілки НЛО, винищувачі, камікадзе, материнський корабель (бос) =====
// Кожен об'єкт живе в 3D: x, y — зміщення, z — відстань від нас (чим менше, тим ближче).
// На сторінці кожен об'єкт — це div з картинкою, який JS пересуває і збільшує, коли він наближається.

let entities = []; // вороги, їхні постріли і предмети — все в одному масиві
let boss = null;
let worldLayer = document.getElementById("world");

const ENEMY_TYPES = {
    asteroid: { hp: 2, r: 0.32, score: 50 },
    ufo: { hp: 4, r: 0.45, score: 120 },
    fighter: { hp: 3, r: 0.4, score: 150 },
    kamikaze: { hp: 2, r: 0.34, score: 180 },  // летить прямо в корабель і розганяється
    bigrock: { hp: 4, r: 0.6, score: 120 },    // великий астероїд: збитий — розколюється на 3 уламки
    boss: { hp: 55, r: 1.6, score: 2500 }
};

// Боси: у кожної локації свій, зі своєю атакою (у levels.js рівень вказує, якого боса кликати)
const BOSSES = {
    // Орбіта Землі: випускає рої дронів-камікадзе
    carrier: { name: "ДРОНОНОСЕЦЬ", hp: 26, r: 1.35, score: 1200, crystals: 5, img: "img/enemies/carrier.webp" },
    // Астероїдне поле: жбурляє розпечені астероїди і б'є гравітаційним променем
    driller: { name: "ГРАВІТАЦІЙНИЙ БУР", hp: 30, r: 1.3, score: 1200, crystals: 5, img: "img/enemies/driller.webp" },
    // Флот прибульців: залпи плазми з трьох гармат і помічники-винищувачі
    mother: { name: "МАТЕРИНСЬКИЙ КОРАБЕЛЬ", hp: 55, r: 1.6, score: 2500, crystals: 10, img: "img/enemies/boss.webp" }
};

// Картинки ворогів (папка img/enemies)
const ENEMY_IMAGES = {
    ufo: "img/enemies/ufo.webp",
    fighter: "img/enemies/fighter.webp",
    kamikaze: "img/enemies/kamikaze.svg",
    bigrock: "img/enemies/bigrock.webp",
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
// (з 2-го сектора камікадзе й великі астероїди трапляються на всіх рівнях)
function randomEnemyType() {
    let weights = Object.assign({}, currentLevel().spawn);
    if (state.loop >= 2) {
        weights.kamikaze = (weights.kamikaze || 0) + 0.08;
        weights.bigrock = (weights.bigrock || 0) + 0.06;
    }
    let sum = 0;
    for (let type in weights) {
        sum += weights[type];
    }
    let roll = Math.random() * sum;
    for (let type in weights) {
        roll -= weights[type];
        if (roll < 0) {
            return type;
        }
    }
    return "ufo";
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

function spawnEnemy(type, bossKind) {
    let info = ENEMY_TYPES[type];
    if (type === "boss") {
        info = BOSSES[bossKind || "mother"];
    }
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
    } else if (type === "bigrock") {
        // великий, повільний і міцний; з тріщинами, що світяться
        e.r = rand(0.55, 0.68);
        e.hp = Math.max(2, Math.round(e.r * 7 * diff));
        e.x = rand(-0.6, 0.6);
        e.y = rand(-0.35, 0.2);
        e.vz = -rand(1.3, 1.8) * (0.8 + diff * 0.2);
        e.rotSpeed = rand(-35, 35);
        createEntityElement(e, "bigrock", imgHtml(ENEMY_IMAGES.bigrock));
        observer.emit("bigrockIncoming", e);
    } else if (type === "kamikaze") {
        // з'являється збоку і летить на корабель, розганяючись
        e.x = rand(-1.6, 1.6);
        e.y = rand(-0.6, 0.2);
        e.vz = -1.6;
        e.rotSpeed = 260;
        createEntityElement(e, "kamikaze", '<div class="warn-ring"></div>' + imgHtml(ENEMY_IMAGES.kamikaze));
        observer.emit("kamikazeIncoming", e);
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
            e.bossKind = bossKind || "mother";
            e.z = 16;
            e.baseX = 0;
            e.baseY = -0.45;
            e.hoverZ = 4.4;
            e.amp = 1.2;
            e.speed = 0.35;
            e.fireTimer = 2;
            e.attackTimer = 3;   // особлива атака: дрони / астероїд
            e.beamTimer = 5;     // промінь бура
            e.beam = null;
            let html = '<div class="aura"></div>' + imgHtml(info.img);
            if (e.bossKind === "driller") {
                html += '<img class="drill" src="img/enemies/drill.webp" alt="" draggable="false">'; // бур крутиться
            }
            createEntityElement(e, "boss boss-" + e.bossKind, html);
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

// великий астероїд розколюється на 3 уламки, що розлітаються в сторони
function spawnFragments(rock) {
    for (let i = 0; i < 3; i += 1) {
        let f = spawnEnemy("asteroid");
        f.fragment = true;               // не рахується в ціль рівня і не дає кристалів
        f.r = rand(0.15, 0.2);
        f.hp = 1;
        f.maxHp = 1;
        f.x = rock.x;
        f.y = rock.y;
        f.z = rock.z;
        let angle = (i / 3) * Math.PI * 2 + rand(-0.5, 0.5);
        f.vx = Math.cos(angle) * 0.55;
        f.vy = Math.sin(angle) * 0.3;
        f.vz = rock.vz * 1.5;            // уламки швидші
        f.rotSpeed = rand(-200, 200);
    }
}

function updateEnemy(e, dt) {
    e.t += dt;
    e.flash = Math.max(0, e.flash - dt);
    e.rot += e.rotSpeed * dt;

    if (e.type === "asteroid" || e.type === "bigrock") {
        e.z += e.vz * dt;
        e.x += (e.vx || 0) * dt; // уламки розлітаються
        e.y += (e.vy || 0) * dt;
        if (e.z < 0.35) {
            e.dead = true;
            // летить прямо в корабель? (можна ухилитися маневром)
            let big = e.type === "bigrock";
            if (hitsShip(e.x, e.y, big ? 0.8 : 0.6, big ? 0.55 : 0.45)) {
                let p = project(e.x, e.y, 0.5);
                explosion(p.x, p.y, H * (big ? 0.2 : 0.12), ["#ffb02e", "#ff5b2e", "#fff2b0"]);
                playerDamage((big ? 20 : (e.fragment ? 7 : 14)) * damageScale());
            }
        }
        return;
    }

    if (e.type === "kamikaze") {
        // розганяється і доводить ціль на корабель; зблизька вже не доводить — можна ухилитися
        e.vz = Math.max(-6, e.vz - 1.6 * dt);
        e.z += e.vz * dt;
        if (e.z > 3.2) {
            let steer = 1.3 * dt;
            e.x += Math.max(-steer, Math.min(steer, ship.x - e.x));
            e.y += Math.max(-steer, Math.min(steer, ship.y - e.y));
        }
        if (e.z < 0.4) {
            e.dead = true;
            let p = project(e.x, e.y, 0.5);
            explosion(p.x, p.y, H * 0.16, ["#ff3b3b", "#ffb02e", "#ffffff"]);
            if (hitsShip(e.x, e.y, 0.45, 0.38)) {
                playerDamage((e.drone ? 12 : 22) * damageScale()); // дрон боса слабший
            } else {
                observer.emit("shotDodged"); // ухилився від камікадзе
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
                bossFire(e, diff);
            }
        }
        if (e.type === "boss") {
            bossSpecial(e, dt);
        }
    }
}

// звичайний вогонь боса
function bossFire(e, diff) {
    let rate = diff * diffMode().fire;
    if (e.bossKind === "mother") {
        enemyFire(e, -0.6);
        enemyFire(e, 0);
        enemyFire(e, 0.6);
        e.fireTimer = rand(1.6, 2.2) / rate;
    } else if (e.bossKind === "carrier") {
        // гармати на крилах — по черзі
        e.side = -(e.side || 1);
        enemyFire(e, e.side * 0.8);
        e.fireTimer = rand(1.6, 2.4) / rate;
    } else {
        enemyFire(e, 0);
        e.fireTimer = rand(2.4, 3.2) / rate;
    }
}

// особливі атаки
function bossSpecial(e, dt) {
    let rate = difficulty() * diffMode().fire;
    e.attackTimer -= dt;
    if (e.bossKind === "carrier" && e.attackTimer <= 0) {
        // випускає двох дронів-камікадзе з ангара
        e.attackTimer = rand(4, 5) / rate;
        for (let i = 0; i < 2; i += 1) {
            let d = spawnEnemy("kamikaze");
            d.drone = true;
            d.fragment = true;   // не дає кристалів і очок як звичайний ворог
            d.r = 0.22;
            d.hp = 1;
            d.maxHp = 1;
            d.x = e.x + (i === 0 ? -0.35 : 0.35);
            d.y = e.y + 0.25;
            d.z = e.z - 0.3;
            d.vz = -1.2;
        }
    }
    if (e.bossKind === "driller") {
        if (e.attackTimer <= 0) {
            // жбурляє розпечений астероїд у бік корабля
            e.attackTimer = rand(3.2, 4.2) / rate;
            let rock = spawnEnemy("bigrock");
            rock.fragment = true;
            rock.r = rand(0.42, 0.5);
            rock.hp = Math.max(2, Math.round(3 * diffMode().hp));
            rock.maxHp = rock.hp;
            rock.x = e.x + rand(-0.4, 0.4);
            rock.y = e.y + 0.2;
            rock.z = e.z - 0.3;
            rock.vz = -2.4;
            let time = rock.z / 2.4;
            rock.vx = (ship.x - rock.x) / time * 0.8;
            rock.vy = (ship.y - rock.y) / time * 0.6;
        }
        updateBeam(e, dt);
    }
}

// ----- Гравітаційний промінь бура -----
// Спершу 1.2 с на місці корабля світиться червона смуга-попередження, потім б'є промінь.
// Хто встиг відлетіти вбік — цілий.
const BEAM_WARN = 1.2;
const BEAM_FIRE = 0.35;
const BEAM_HALF = 0.32;   // півширина променя (у світових одиницях)

function updateBeam(e, dt) {
    if (e.beam === null) {
        e.beamTimer -= dt;
        if (e.beamTimer <= 0) {
            let el = document.createElement("div");
            el.className = "boss-beam warn";
            worldLayer.append(el);
            e.beam = { x: ship.x, t: 0, fired: false, el: el };
            observer.emit("beamWarning");
        }
        return;
    }
    let b = e.beam;
    b.t += dt;
    if (!b.fired && b.t >= BEAM_WARN) {
        b.fired = true;
        b.el.className = "boss-beam fire";
        addShake(8);
        observer.emit("beamFired");
        if (Math.abs(ship.x - b.x) < BEAM_HALF) {
            playerDamage(18 * damageScale());
        } else {
            observer.emit("beamDodged");
        }
    }
    if (b.t >= BEAM_WARN + BEAM_FIRE) {
        removeBeam(e);
        e.beamTimer = rand(5, 6.5) / (difficulty() * diffMode().fire);
    }
}

function removeBeam(e) {
    if (e.beam) {
        e.beam.el.remove();
        e.beam = null;
    }
}

// смуга променя — вертикальна колона на всю висоту, там, де був корабель
function drawBeam(e) {
    let b = e.beam;
    let p = project(b.x, 0, 1.5);
    let width = BEAM_HALF * 2 * focal() / 1.5;
    b.el.style.transform = "translateX(" + (p.x - width / 2) + "px)";
    b.el.style.width = width + "px";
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
    if (e.type === "asteroid" || e.type === "bigrock" || e.type === "kamikaze") {
        angle = e.rot;
    }
    if (e.type === "fighter") {
        angle = Math.cos(e.t * e.speed + e.phase) * 20; // нахил у поворотах
    }

    e.el.style.transform = "translate(" + p.x + "px, " + p.y + "px) scale(" + scale + ")";
    if (e.beam) {
        drawBeam(e);
    }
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
