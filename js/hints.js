"use strict";

// ===== Підказки і міні-навчання =====
// Підказка — невеликий напис унизу екрана. Гра НЕ зупиняється.
// Навчальні підказки з'являються, коли вперше трапляється потрібна ситуація,
// і зникають назавжди, щойно гравець зробив те, що в них написано.
// Ще кілька ситуаційних порад (слабкий корпус, бос) — не частіше разу за гру.
// Усе вимикається в Налаштуваннях → «Підказки».

const TUTORIAL_KEY = "starHunterTutorial";

// тексти: [для телефона, для комп'ютера]
const HINTS = {
    fire: ["Тримай палець на ворогові — гармати б'ють чергою", "Наведи приціл на ворога і тримай ЛКМ — гармати б'ють чергою"],
    crystals: ["За збитих ворогів — 💎. Витрачай їх в Ангарі на покращення", "За збитих ворогів — 💎. Витрачай їх в Ангарі на покращення"],
    dodge: ["Ворог стріляє! Свайпни вбік, щоб ухилитися", "Ворог стріляє! WASD або стрілки — ухилитися"],
    pickup: ["Торкнись ⚡ або 🔋, щоб підібрати: ⚡ — заряд EMP, 🔋 — ремонт", "Клацни по ⚡ або 🔋, щоб підібрати: ⚡ — заряд EMP, 🔋 — ремонт"],
    shield: ["Щит прийняв удар. Він вмикається сам і відновлюється, якщо 3 с не отримувати шкоди", "Щит прийняв удар. Він вмикається сам і відновлюється, якщо 3 с не отримувати шкоди"],
    emp: ["EMP заряджено! Натисни кнопку EMP — знищить усіх ворогів поруч", "EMP заряджено! Натисни E — знищить усіх ворогів поруч"],
    empAgain: ["EMP давно заряджений — не забувай про кнопку EMP", "EMP давно заряджений — не забувай про E"],
    kamikaze: ["Камікадзе! Збий його, поки не врізався, — або свайпни вбік в останню мить", "Камікадзе! Збий його, поки не врізався, — або ухились в останню мить"],
    bigrock: ["Великий астероїд розколюється на 3 уламки — будь готовий", "Великий астероїд розколюється на 3 уламки — будь готовий"],
    beam: ["Червона смуга — туди вдарить промінь! Свайпни вбік", "Червона смуга — туди вдарить промінь! Ухились убік (WASD)"],
    lowHull: ["Корпус слабкий — підбирай батареї 🔋", "Корпус слабкий — підбирай батареї 🔋"],
    boss: ["Бос! Його атаки можна збивати лазером, а EMP б'є по ньому дуже сильно", "Бос! Його атаки можна збивати лазером, а EMP б'є по ньому дуже сильно"]
};

// які навчальні підказки вже засвоєні (зберігаються назавжди)
let learned = {};
// ситуаційні поради, вже показані в цій грі
let shownThisRun = {};

let hintEl = document.getElementById("hint");
let hintNow = null;      // яка підказка зараз на екрані
let hintTime = 0;        // скільки секунд вона вже висить
let hintGap = 0;         // пауза до наступної підказки, с
let hintQueue = [];      // черга: показуємо по одній
let hintLast = {};       // коли (ігровий час) підказку показували востаннє
let gameClock = 0;       // ігровий час цієї гри, с (на паузі стоїть)
let empReadyTime = 0;    // скільки секунд EMP заряджений і не використаний

const HINT_SHOW = 6;     // скільки висить підказка, якщо гравець нічого не зробив, с
const HINT_REPEAT = 25;  // через скільки секунд можна нагадати ще раз

function loadTutorial() {
    let saved = localStorage.getItem(TUTORIAL_KEY);
    learned = saved ? JSON.parse(saved) : {};
}

function saveTutorial() {
    localStorage.setItem(TUTORIAL_KEY, JSON.stringify(learned));
}

function resetTutorial() {
    learned = {};
    hintLast = {};
    saveTutorial();
}

function hintText(id) {
    return HINTS[id][isTouch ? 0 : 1];
}

// попросити показати підказку (якщо вона ще потрібна)
function hint(id) {
    if (!settings.hints || !gameRunning || learned[id] || hintNow === id || hintQueue.indexOf(id) !== -1) {
        return;
    }
    if (hintLast[id] !== undefined && gameClock - hintLast[id] < HINT_REPEAT) {
        return;
    }
    hintQueue.push(id);
}

// гравець зробив те, чого вчила підказка — більше її не показуємо
function hintDone(id) {
    if (!learned[id]) {
        learned[id] = true;
        saveTutorial();
    }
    let i = hintQueue.indexOf(id);
    if (i !== -1) {
        hintQueue.splice(i, 1);
    }
    if (hintNow === id) {
        hideHint();
    }
}

function hideHint() {
    if (hintNow !== null) {
        hintGap = 1; // між підказками — секунда тиші, щоб вони не злипались
    }
    hintNow = null;
    hintEl.classList.remove("show");
}

// ситуаційна порада: раз за гру, не "вчиться" назавжди
function tip(id) {
    if (shownThisRun[id]) {
        return;
    }
    shownThisRun[id] = true;
    if (settings.hints && gameRunning && hintQueue.indexOf(id) === -1) {
        hintQueue.push(id);
    }
}

// підказки, які лише розповідають (нічого робити не треба), засвоюються одразу після показу
const INFO_ONLY = { crystals: true, shield: true };

// кожен кадр гри (викликає update у main.js)
function updateHints(dt) {
    gameClock += dt;

    // EMP заряджений, а гравець не користується — нагадаємо
    if (state.charge >= EMP_FULL) {
        empReadyTime += dt;
        if (empReadyTime > 1.5) {
            hint("emp");
        }
        if (learned.emp && empReadyTime > 12) {
            tip("empAgain");
        }
    } else {
        empReadyTime = 0;
    }

    if (hintNow !== null) {
        hintTime += dt;
        if (hintTime > HINT_SHOW) {
            hideHint();
        }
        return;
    }
    if (hintGap > 0) {
        hintGap -= dt;
        return;
    }
    if (hintQueue.length > 0 && settings.hints) {
        let id = hintQueue.shift();
        hintNow = id;
        hintTime = 0;
        hintLast[id] = gameClock;
        hintEl.textContent = hintText(id);
        hintEl.classList.add("show");
        if (INFO_ONLY[id]) {
            learned[id] = true;
            saveTutorial();
        }
    }
}

// ----- Коли що підказувати -----

observer.subscribe("gameStarted", function () {
    gameClock = 0;
    empReadyTime = 0;
    hintQueue = [];
    hintLast = {};
    shownThisRun = {};
    hideHint();
    hintGap = 2.5; // перша підказка — через пару секунд після старту, коли зникне назва рівня
    hint("fire");
});

observer.subscribe("enemyDestroyed", function (e) {
    if (e.kind === "enemy") {
        hintDone("fire");
        hint("crystals");
        if (e.type === "kamikaze") {
            hintDone("kamikaze");
        }
        if (e.type === "bigrock") {
            hintDone("bigrock");
        }
    }
});

observer.subscribe("kamikazeIncoming", function () {
    hint("kamikaze");
});

observer.subscribe("beamWarning", function () {
    hint("beam");
});
observer.subscribe("beamDodged", function () {
    hintDone("beam");
});

observer.subscribe("bigrockIncoming", function () {
    hint("bigrock");
});

observer.subscribe("enemyFired", function () {
    if (learned.fire) {
        hint("dodge");
    }
});
observer.subscribe("dodge", function () {
    hintDone("dodge");
});

observer.subscribe("pickupSpawned", function () {
    hint("pickup");
});
observer.subscribe("itemPicked", function () {
    hintDone("pickup");
});

observer.subscribe("blocked", function () {
    hint("shield");
});

observer.subscribe("empUsed", function () {
    hintDone("emp");
    empReadyTime = 0;
});

observer.subscribe("hullChanged", function (hull) {
    if (hull < state.maxHull * 0.35) {
        tip("lowHull");
    }
});

observer.subscribe("bossAppeared", function () {
    tip("boss");
});

function hintsOff() {
    hintQueue = [];
    hideHint();
}
observer.subscribe("gameOver", hintsOff);
observer.subscribe("menuOpened", hintsOff);

loadTutorial();
