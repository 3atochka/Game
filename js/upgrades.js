"use strict";

// ===== Кристали і покращення корабля (Ангар) =====
// Кристали дають за збитих ворогів. Вони і куплені покращення зберігаються НАЗАВЖДИ —
// не зникають після програшу. Купують їх в Ангарі (кнопка в головному меню).

const META_KEY = "starHunterMeta";
// Версія економіки. Якщо збережені дані старішої версії — кристали й покращення
// скидаються до 0 (так було при переході на новий баланс). Щоб скинути ще раз — збільш число.
const META_VERSION = 3; // 3 — скидання після нового балансу (дорожча й слабша прокачка)

// скільки кристалів за ворога (без множника сектора: інакше все прокачувалось за 1–2 забіги).
// За босів — у BOSSES (enemies.js): дрононосець і бур по 3, материнський корабель 8
const CRYSTALS_FOR = { asteroid: 1, ufo: 1, fighter: 1, kamikaze: 1, bigrock: 1 };

// ціна кожного з 5 рівнів покращення. Усі 4 покращення до максимуму — 7240 💎.
// За симуляцією ботом середній гравець заробляє ~200 💎 за забіг без прокачки і ~400 з повною,
// тож повна прокачка — це ~20 забігів (~2 години гри). Раніше (3200 💎) — лише ~5 забігів.
const UPGRADE_COSTS = [60, 150, 300, 500, 800];
const UPGRADE_MAX = UPGRADE_COSTS.length;

let meta = {
    version: META_VERSION,
    crystals: 0,
    levels: { damage: 0, hull: 0, fireRate: 0, shield: 0 }
};

// ----- Що дає кожне покращення (lvl — від 0 до 5) -----

// Покращення помірні: з повною прокачкою середній гравець проходить приблизно вдвічі більше рівнів
// (за симуляцією 8–11 → 17–23). Раніше вогнева міць зростала ×4.5, і корабель летів майже вічно.

function shotDamage(lvl) {          // шкода одного пострілу: 1 -> 2
    return 1 + 0.2 * lvl;
}

function maxHullFor(lvl) {          // запас корпусу: 100 -> 175
    return 100 + 15 * lvl;
}

function fireDelayFor(lvl) {        // перезарядка гармат, с: 0.13 -> ~0.09 (темп ×1.43)
    return 0.13 * (1 - 0.06 * lvl);
}

function shieldPowerFor(lvl) {      // у скільки разів міцніший і швидше заряджається щит: 1 -> 2
    return 1 + 0.2 * lvl;
}

const UPGRADES = [
    {
        id: "damage",
        name: "Урон",
        text: function (lvl) {
            return "шкода ×" + shotDamage(lvl).toFixed(1);
        }
    },
    {
        id: "hull",
        name: "Корпус",
        text: function (lvl) {
            return "запас " + maxHullFor(lvl);
        }
    },
    {
        id: "fireRate",
        name: "Скорострільність",
        text: function (lvl) {
            return "темп ×" + (0.13 / fireDelayFor(lvl)).toFixed(2);
        }
    },
    {
        id: "shield",
        name: "Щит",
        text: function (lvl) {
            return "міцність ×" + shieldPowerFor(lvl).toFixed(2).replace(/0$/, "");
        }
    }
];

// ----- Поточні значення для гри -----

function currentShotDamage() {
    return shotDamage(meta.levels.damage);
}

function currentFireDelay() {
    return fireDelayFor(meta.levels.fireRate);
}

function currentShieldPower() {
    return shieldPowerFor(meta.levels.shield);
}

// корпус береться з покращення (викликає startGame)
function applyUpgrades() {
    state.maxHull = maxHullFor(meta.levels.hull) + perkHullBonus(); // + перк «Броня» цього забігу (perks.js)
    state.hull = Math.min(state.hull, state.maxHull);
}

// ----- Збереження -----

function saveMeta() {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
}

function loadMeta() {
    let saved = localStorage.getItem(META_KEY);
    if (saved) {
        let data = JSON.parse(saved);
        if (data.version === META_VERSION) {
            meta.crystals = data.crystals || 0;
            for (let id in meta.levels) {
                meta.levels[id] = (data.levels && data.levels[id]) || 0;
            }
            return;
        }
        // дані старої економіки — починаємо прокачку з нуля (meta вже нульова)
    }
    saveMeta();
}

// ----- Кристали за збитих ворогів -----

function addCrystals(amount) {
    meta.crystals += amount;
    saveMeta();
}

observer.subscribe("enemyDestroyed", function (e) {
    if (e.kind !== "enemy" || e.fragment || (e.type !== "boss" && !CRYSTALS_FOR[e.type])) {
        return; // збита плазма й уламки великого астероїда кристалів не дають
    }
    let base = e.type === "boss" ? BOSSES[e.bossKind].crystals : CRYSTALS_FOR[e.type];
    let amount = Math.ceil(base * diffMode().crystals * perkCrystalMult()); // «Складно» — +50%
    addCrystals(amount);
    let p = project(e.x, e.y, e.z);
    popup(p.x, p.y + 30, "+" + amount + " 💎", "#6df2ff");
});

// ===== Екран Ангару =====

let hangarMenu = document.getElementById("hangarMenu");
let upgradeList = document.getElementById("upgradeList");

function buyUpgrade(id) {
    let lvl = meta.levels[id];
    if (lvl >= UPGRADE_MAX || meta.crystals < UPGRADE_COSTS[lvl]) {
        return;
    }
    meta.crystals -= UPGRADE_COSTS[lvl];
    meta.levels[id] = lvl + 1;
    saveMeta();
    observer.emit("upgradeBought", id);
    drawHangar();
}

// картки покращень: назва, 5 поділок рівня, що дає зараз -> після покупки, кнопка з ціною
function drawHangar() {
    document.getElementById("hangarCrystals").textContent = meta.crystals;
    upgradeList.innerHTML = "";
    for (let i = 0; i < UPGRADES.length; i += 1) {
        let up = UPGRADES[i];
        let lvl = meta.levels[up.id];
        let card = document.createElement("div");
        card.className = "upgrade";

        let pips = "";
        for (let k = 0; k < UPGRADE_MAX; k += 1) {
            pips += '<span class="pip' + (k < lvl ? " on" : "") + '"></span>';
        }
        let effect = up.text(lvl);
        if (lvl < UPGRADE_MAX) {
            effect += " → " + up.text(lvl + 1);
        }

        card.innerHTML =
            '<div class="up-name">' + up.name + "</div>" +
            '<div class="pips">' + pips + "</div>" +
            '<div class="up-text">' + effect + "</div>";

        let btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn up-buy";
        if (lvl >= UPGRADE_MAX) {
            btn.textContent = "МАКС";
            btn.disabled = true;
        } else {
            let cost = UPGRADE_COSTS[lvl];
            btn.textContent = "💎 " + cost;
            btn.disabled = meta.crystals < cost;
            btn.onclick = function () {
                buyUpgrade(up.id);
            };
        }
        card.append(btn);
        upgradeList.append(card);
    }
}

function openHangar() {
    drawHangar();
    document.getElementById("menu").classList.add("hidden");
    hangarMenu.classList.remove("hidden");
}

function closeHangar() {
    hangarMenu.classList.add("hidden");
    document.getElementById("menu").classList.remove("hidden");
    if (updateReady) {
        location.reload(); // поки був в Ангарі, прийшла нова версія гри (main.js)
    }
}

document.getElementById("hangarBtn").onclick = openHangar;
document.getElementById("hangarBackBtn").onclick = closeHangar;

loadMeta();
