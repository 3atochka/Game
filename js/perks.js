"use strict";

// ===== Покращення забігу (перки) =====
// Після кожного боса (раз за сектор) гра пропонує 3 випадкові картки — гравець бере одну.
// Вони діють лише до кінця цього забігу (на відміну від Ангару, де покращення назавжди),
// тому кожен забіг виходить трохи іншим.

const PERK_MAX = 3; // кожну картку можна взяти до 3 разів (рівні ★★★)

// "(разом +50%)" — лише коли картку беруть не вперше
function total(level, value) {
    return level > 1 ? " (разом +" + value + ")" : "";
}

const PERKS = [
    {
        id: "power", icon: "💥", name: "Посилені заряди",
        text: function (l) { return "Шкода лазера +25%" + total(l, 25 * l + "%"); }
    },
    {
        id: "rapid", icon: "🔥", name: "Форсаж гармат",
        text: function (l) { return "Гармати стріляють на 20% частіше" + total(l, 20 * l + "%"); }
    },
    {
        id: "crit", icon: "🎯", name: "Снайпер",
        text: function (l) { return "Шанс " + 15 * l + "% на критичний постріл ×2.5"; }
    },
    {
        id: "split", icon: "🔱", name: "Розщеплений промінь",
        text: function (l) { return "Промінь перескакує ще на " + l + " " + (l === 1 ? "ворога" : "ворогів") + " (50% шкоди)"; }
    },
    {
        id: "blast", icon: "💣", name: "Ланцюгова реакція",
        text: function (l) { return "Збитий ворог вибухає і б'є сусідів на " + (1.5 * l).toFixed(1); }
    },
    {
        id: "salvage", icon: "♻️", name: "Збирач уламків",
        text: function (l) { return "+" + l + " корпусу за кожного збитого ворога"; }
    },
    {
        id: "armor", icon: "🛡️", name: "Броня",
        text: function (l) { return "Запас корпусу +25" + total(l, 25 * l) + " і одразу +25 до корпусу"; }
    },
    {
        id: "capacitor", icon: "🌀", name: "Конденсатор",
        text: function (l) { return "EMP заряджається на " + 50 * l + "% швидше"; }
    },
    {
        id: "magnet", icon: "🧲", name: "Магніт",
        text: function (l) { return "Предмети ⚡ і 🔋 з'являються на " + 40 * l + "% частіше"; }
    },
    {
        id: "vein", icon: "💎", name: "Кристальна жила",
        text: function (l) { return "+" + 25 * l + "% кристалів у цьому забігу"; }
    },
    {
        // разова: не має рівнів, з'являється, лише коли корпус пошкоджено
        id: "repair", icon: "🔧", name: "Ремонт", once: true,
        text: function () { return "Відновити половину корпусу"; }
    }
];

let choosingPerk = false;
let perkOptions = [];
let perkAfter = null; // що зробити після вибору (почати гіперстрибок)
let perkMenu = document.getElementById("perkMenu");
let perkReadyAt = 0;  // картки "оживають" не одразу — щоб не вибрати випадково пальцем, що стріляв

function perkLevel(id) {
    return (state.perks && state.perks[id]) || 0;
}

function findPerk(id) {
    for (let i = 0; i < PERKS.length; i += 1) {
        if (PERKS[i].id === id) {
            return PERKS[i];
        }
    }
    return null;
}

// ----- Що дають перки (їх читають інші файли) -----

function perkDamage() {          // множник шкоди лазера
    return 1 + 0.25 * perkLevel("power");
}

function perkFireRate() {        // у скільки разів швидше стріляють гармати
    return 1 + 0.2 * perkLevel("rapid");
}

function perkCritChance() {
    return 0.15 * perkLevel("crit");
}

function perkChargeMult() {      // множник заряду EMP
    return 1 + 0.5 * perkLevel("capacitor");
}

function perkPickupMult() {      // у скільки разів частіше предмети
    return 1 + 0.4 * perkLevel("magnet");
}

function perkCrystalMult() {
    return 1 + 0.25 * perkLevel("vein");
}

function perkHullBonus() {       // додатковий запас корпусу
    return 25 * perkLevel("armor");
}

// ----- Розщеплений промінь: після влучання промінь перескакує на найближчих ворогів -----

function splitBeam(from, damage) {
    let jumps = perkLevel("split");
    if (jumps === 0) {
        return;
    }
    let start = project(from.x, from.y, from.z);
    let near = [];
    for (let i = 0; i < entities.length; i += 1) {
        let e = entities[i];
        if (e === from || e.dead || e.kind !== "enemy") {
            continue;
        }
        let p = project(e.x, e.y, e.z);
        let dx = p.x - start.x;
        let dy = p.y - start.y;
        let dist = dx * dx + dy * dy;
        if (dist < (W * 0.4) * (W * 0.4)) {
            near.push({ e: e, p: p, dist: dist });
        }
    }
    near.sort(function (a, b) {
        return a.dist - b.dist;
    });
    for (let i = 0; i < Math.min(jumps, near.length); i += 1) {
        fireLaser(start.x, start.y, near[i].p.x, near[i].p.y);
        sparks(near[i].p.x, near[i].p.y, "#b8f3ff", 5);
        damageEnemy(near[i].e, damage * 0.5);
    }
}

// ----- Ланцюгова реакція і Збирач уламків: коли ворог збитий -----

observer.subscribe("enemyDestroyed", function (e) {
    if (e.kind !== "enemy" || !gameRunning) {
        return;
    }
    let salvage = perkLevel("salvage");
    if (salvage > 0 && state.hull > 0) {
        state.hull = Math.min(state.maxHull, state.hull + salvage);
    }
    let blast = perkLevel("blast");
    if (blast > 0 && !empBurst) {
        let c = project(e.x, e.y, e.z);
        let radius = Math.max(W * 0.08, e.r * c.s * 2.6);
        shockwave(c.x, c.y, radius, "#ffb02e");
        for (let i = 0; i < entities.length; i += 1) {
            let o = entities[i];
            if (o.dead || o.kind !== "enemy") {
                continue;
            }
            let p = project(o.x, o.y, o.z);
            let dx = p.x - c.x;
            let dy = p.y - c.y;
            if (dx * dx + dy * dy < radius * radius) {
                damageEnemy(o, 1.5 * blast); // може запустити наступний вибух — звідси «ланцюгова»
            }
        }
    }
});

// ----- Вибір картки -----

function availablePerks() {
    let list = [];
    for (let i = 0; i < PERKS.length; i += 1) {
        let perk = PERKS[i];
        if (perk.once) {
            if (perk.id === "repair" && state.hull < state.maxHull * 0.8) {
                list.push(perk);
            }
        } else if (perkLevel(perk.id) < PERK_MAX) {
            list.push(perk);
        }
    }
    return list;
}

function pickRandom(list, count) {
    let copy = list.slice();
    let result = [];
    while (result.length < count && copy.length > 0) {
        let i = Math.floor(Math.random() * copy.length);
        result.push(copy[i]);
        copy.splice(i, 1);
    }
    return result;
}

function perkStars(level) {
    let text = "";
    for (let i = 0; i < PERK_MAX; i += 1) {
        text += i < level ? "★" : "☆";
    }
    return text;
}

// показати 3 картки; after — що робити після вибору
function openPerkChoice(after) {
    let options = pickRandom(availablePerks(), 3);
    if (options.length === 0) {
        if (after) {
            after();
        }
        return;
    }
    perkOptions = options;
    perkAfter = after || null;
    choosingPerk = true;
    paused = true;                       // гра стоїть, поки гравець обирає
    state.pendingPerk = true;            // закрив гру на виборі — запропонуємо знову
    saveProgress();
    releaseAll();                        // touch.js
    gameEl.classList.remove("playing");
    gameEl.classList.add("frozen");
    banner.classList.remove("show");

    let box = document.getElementById("perkCards");
    box.innerHTML = "";
    for (let i = 0; i < options.length; i += 1) {
        let perk = options[i];
        let next = perkLevel(perk.id) + 1;
        let card = document.createElement("button");
        card.type = "button";
        card.className = "perk-card";
        card.innerHTML =
            '<span class="perk-key">' + (i + 1) + '</span>' +
            '<span class="perk-icon">' + perk.icon + '</span>' +
            '<span class="perk-name">' + perk.name + '</span>' +
            '<span class="perk-text">' + perk.text(next) + '</span>' +
            '<span class="perk-level">' + (perk.once ? "разово" : perkStars(next)) + '</span>';
        card.onclick = function () {
            choosePerk(i);
        };
        box.append(card);
    }
    perkReadyAt = performance.now() + 600;
    perkMenu.classList.add("arming");
    setTimeout(function () {
        perkMenu.classList.remove("arming");
    }, 600);
    perkMenu.classList.remove("hidden");
    observer.emit("perkChoice");
}

function choosePerk(index) {
    if (!choosingPerk || performance.now() < perkReadyAt || !perkOptions[index]) {
        return;
    }
    let perk = perkOptions[index];
    if (!state.perks) {
        state.perks = {};
    }
    if (perk.id === "repair") {
        state.hull = Math.min(state.maxHull, state.hull + Math.round(state.maxHull / 2));
    } else {
        state.perks[perk.id] = perkLevel(perk.id) + 1;
    }
    if (perk.id === "armor") {
        state.maxHull += 25;
        state.hull += 25;
    }
    observer.emit("hullChanged", state.hull);

    choosingPerk = false;
    paused = false;
    state.pendingPerk = false;
    perkMenu.classList.add("hidden");
    gameEl.classList.add("playing");
    gameEl.classList.remove("frozen");
    saveProgress();
    observer.emit("perkChosen", perk);
    let after = perkAfter;
    perkAfter = null;
    if (after) {
        after();
    }
}

// клавіші 1, 2, 3 на комп'ютері
window.addEventListener("keydown", function (event) {
    if (!choosingPerk) {
        return;
    }
    let n = ["Digit1", "Digit2", "Digit3", "Numpad1", "Numpad2", "Numpad3"].indexOf(event.code);
    if (n !== -1) {
        choosePerk(n % 3);
    }
});

// активні перки — короткий список (для екрана паузи)
function perkSummary() {
    let parts = [];
    for (let i = 0; i < PERKS.length; i += 1) {
        let level = perkLevel(PERKS[i].id);
        if (level > 0) {
            parts.push(PERKS[i].icon + " " + PERKS[i].name + (level > 1 ? " ×" + level : ""));
        }
    }
    return parts.join(" · ");
}

function closePerkMenu() {
    choosingPerk = false;
    perkAfter = null;
    perkMenu.classList.add("hidden");
}
observer.subscribe("gameOver", closePerkMenu);
observer.subscribe("menuOpened", closePerkMenu);
