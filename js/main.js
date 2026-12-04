"use strict";

// ===== Головний файл: ігровий цикл, рівні, HUD, меню =====

let gameEl = document.getElementById("game");
let W = window.innerWidth;
let H = window.innerHeight;

let gameRunning = false;
let paused = false;
let levelPhase = "play"; // "play" — бій, "boss" — бос, "warp" — гіперстрибок
let spawnTimer = 1;
let warpTimer = 0;
let warpSwitched = false;
let lastTime = 0;

let mouse = { x: W / 2, y: H / 2 };

// ----- 3D-проєкція: перетворює (x, y, z) у точку на екрані -----

function focal() {
    return Math.min(H * 0.9, W * 0.6);
}

function project(x, y, z) {
    let F = focal();
    // світ зміщується навпаки до руху корабля: ближчі об'єкти — сильніше
    return {
        x: W / 2 + ((x - ship.x) / z) * F + parallaxX() * 0.3,
        y: H * 0.42 + ((y - ship.y) / z) * F + parallaxY() * 0.3,
        s: F / z
    };
}

// кабіна і космос злегка "хитаються" за мишкою
// (на телефоні — ні: інакше кабіна смикалась би після кожного дотику)
function parallaxX() {
    if (isTouch) {
        return 0;
    }
    return -(mouse.x - W / 2) / (W / 2) * W * 0.012;
}

function parallaxY() {
    if (isTouch) {
        return 0;
    }
    return -(mouse.y - H / 2) / (H / 2) * H * 0.012;
}

window.addEventListener("resize", function () {
    W = window.innerWidth;
    H = window.innerHeight;
});

// ===== Рівні =====

function updateLevel(dt) {
    let lvl = currentLevel();

    if (levelPhase === "warp") {
        warpTimer -= dt;
        starSpeed += (35 - starSpeed) * dt * 2;
        // посередині гіперстрибка — змінюємо вигляд космосу
        if (!warpSwitched && warpTimer < 1.2) {
            warpSwitched = true;
            flashWhite();
            applyLevelLook();
            observer.emit("levelChanged", currentLevel());
        }
        if (warpTimer <= 0) {
            levelPhase = "play";
            spawnTimer = 1.5;
            gameEl.classList.remove("warp");
        }
        return;
    }

    starSpeed += (2.2 - starSpeed) * dt * 2;

    if (levelPhase === "play") {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
            spawnTimer = lvl.spawnEvery / difficulty();
            if (enemyCount() < 4 + state.loop) {
                spawnEnemy(randomEnemyType());
            }
        }
        if (state.kills >= lvl.goal) {
            if (lvl.boss) {
                levelPhase = "boss";
                spawnEnemy("boss", lvl.boss);
                showBanner(BOSSES[lvl.boss].name, true);
                observer.emit("bossAppeared", lvl.boss);
            } else {
                completeLevel();
            }
        }
    }

    if (levelPhase === "boss") {
        // поки материнський корабель живий — інколи прилітають помічники
        // (інші боси приводять своїх: дронів або астероїди)
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
            spawnTimer = 4;
            if (lvl.boss === "mother" && enemyCount() < 3) {
                spawnEnemy("fighter");
            }
        }
        if (boss === null) {
            completeLevel();
        }
    }
}

function completeLevel() {
    // прибираємо залишки ворогів
    for (let i = 0; i < entities.length; i += 1) {
        let e = entities[i];
        if (!e.dead && e.kind !== "pickup") {
            let p = project(e.x, e.y, e.z);
            sparks(p.x, p.y, "#ffffff", 10);
            e.dead = true;
        }
    }
    state.score += 500 * state.loop;
    state.kills = 0;
    state.levelIndex += 1;
    if (state.levelIndex >= levels.length) {
        state.levelIndex = 0;
        state.loop += 1;
    }
    // після боса (сектор пройдено) гравець обирає покращення (perks.js), потім — гіперстрибок.
    // Картка після кожного рівня робила гру втричі легшою, тому — раз за сектор
    if (state.levelIndex === 0) {
        levelPhase = "between";
        openPerkChoice(startWarp);
    } else {
        startWarp();
    }
}

function startWarp() {
    levelPhase = "warp";
    warpTimer = 2.6;
    warpSwitched = false;
    gameEl.classList.add("warp");
    showBanner("ГІПЕРСТРИБОК → " + currentLevel().name.toUpperCase(), false);
    observer.emit("warpStart");
}

// ===== Оновлення (логіка) та відображення (DOM) =====

function update(dt) {
    updateStars(dt);
    updateEffects(dt);

    if (!gameRunning || paused) {
        return;
    }

    updateLevel(dt);
    updatePlayer(dt);
    updateMechanics(dt);
    updateHints(dt);

    for (let i = 0; i < entities.length; i += 1) {
        let e = entities[i];
        if (e.dead) {
            continue;
        }
        if (e.kind === "enemy") {
            updateEnemy(e, dt);
        } else if (e.kind === "shot") {
            updateShot(e, dt);
        } else if (e.kind === "pickup") {
            updatePickup(e, dt);
        }
    }
    // видаляємо знищені: і з масиву, і зі сторінки
    for (let i = entities.length - 1; i >= 0; i -= 1) {
        if (entities[i].dead) {
            entities[i].el.remove();
            entities.splice(i, 1);
        }
    }
    updateHud();
}

function render() {
    // далекий космос ледь зміщується і нахиляється, коли корабель маневрує
    let bank = ship.vx * 2;
    document.getElementById("backdrop").style.transform =
        "translate(" + (parallaxX() * 0.5 - ship.x * W * 0.03) + "px, " + (parallaxY() * 0.5 - ship.y * H * 0.03) + "px) rotate(" + bank + "deg)";
    document.getElementById("stars").style.transform = "rotate(" + bank + "deg)";
    drawStars();
    for (let i = 0; i < entities.length; i += 1) {
        drawEntity(entities[i]);
    }
    drawPlayer();
    drawEffects();
}

// ігровий цикл: браузер викликає loop ~60 разів на секунду
function loop(now) {
    requestAnimationFrame(loop);
    // на паузі картинка стоїть — не рахуємо і не перемальовуємо її (бережемо батарею)
    if (gameRunning && paused) {
        lastTime = now;
        return;
    }
    // у меню й на екрані програшу зорі за вікном летять із 30 кадрами на секунду замість 60:
    // оку непомітно, а телефон працює вдвічі менше
    // те саме під час гри, якщо в Налаштуваннях увімкнено «Економія батареї»
    if ((!gameRunning || settings.eco) && now - lastTime < 1000 / 30 - 4) {
        return;
    }
    let dt = Math.min(0.05, (now - lastTime) / 1000 || 0);
    lastTime = now;
    update(dt);
    render();
}

// ===== HUD =====

let hud = document.getElementById("hud");
let banner = document.getElementById("banner");

// HUD оновлюється щокадру, але сторінку змінюємо лише тоді, коли значення справді змінилось:
// кожна зміна тексту чи ширини змушує браузер перераховувати розкладку
let hudCache = {};

function setText(id, text) {
    text = String(text);
    if (hudCache[id] !== text) {
        hudCache[id] = text;
        document.getElementById(id).textContent = text;
    }
}

// смужка заповнюється обрізанням (clip-path): без перерахунку розкладки сторінки.
// Від'ємні відступи зверху/знизу/зліва — щоб не обрізати світіння смужки
function setWidth(id, percent) {
    let rest = Math.round((100 - Math.max(0, Math.min(100, percent))) * 2) / 2; // крок 0.5% — оку не видно
    if (hudCache[id] !== rest) {
        hudCache[id] = rest;
        document.getElementById(id).style.clipPath = "inset(-2vh " + rest + "% -2vh -2vh round 1vh)";
    }
}

function updateHud() {
    let lvl = currentLevel();
    setText("hullText", Math.round(state.hull / state.maxHull * 100) + "%");
    setWidth("hullBar", state.hull / state.maxHull * 100);
    setWidth("energyBar", state.energy);
    setText("levelName", lvl.name);
    setText("sectorText", "СЕКТОР " + state.loop);
    setText("scoreText", state.score);
    setText("bestText", Math.max(state.best, state.score));
    setText("crystalText", meta.crystals);
    setWidth("chargeBar", state.charge);

    let center = document.getElementById("centerPanel");
    if (levelPhase === "boss" && boss) {
        center.classList.add("boss-mode");
        setWidth("goalBar", boss.hp / boss.maxHp * 100);
        setText("goalText", "БОС: " + Math.ceil(boss.hp) + " / " + boss.maxHp);
    } else {
        center.classList.remove("boss-mode");
        setWidth("goalBar", Math.min(100, state.kills / lvl.goal * 100));
        setText("goalText", levelPhase === "warp" ? "Гіперстрибок..." : "Знищено: " + state.kills + " / " + lvl.goal);
    }

    // заряд EMP: смужка в HUD і кнопка на телефоні, що заповнюється по колу
    let ready = state.charge >= EMP_FULL;
    document.getElementById("chargeBar").classList.toggle("ready", ready);
    document.getElementById("chargeLabel").classList.toggle("ready", ready);
    let pct = Math.floor(state.charge);
    if (hudCache.empPct !== pct) {
        hudCache.empPct = pct;
        empBtn.style.setProperty("--charge", pct);
    }
    empBtn.classList.toggle("ready", ready);
}

function showBanner(text, danger) {
    banner.textContent = text;
    banner.classList.toggle("danger", danger);
    restartClass(banner, "show");
}

// ===== Меню =====

let menu = document.getElementById("menu");
let pauseMenu = document.getElementById("pauseMenu");
let gameOverMenu = document.getElementById("gameOverMenu");
let continueBtn = document.getElementById("continueBtn");

function clearWorld() {
    for (let i = 0; i < entities.length; i += 1) {
        entities[i].el.remove();
        removeBeam(entities[i]); // промінь бура, якщо був
    }
    entities = [];
    boss = null;
}

function startGame(isNew) {
    initAudio();
    startMusic();
    document.activeElement.blur(); // щоб пробіл не "натискав" кнопку меню
    state.maxHull = maxHullFor(meta.levels.hull); // покращення «Корпус» (upgrades.js)
    if (isNew) {
        resetProgress();
    } else {
        loadProgress();
    }
    applyUpgrades();
    clearWorld();
    levelPhase = "play";
    spawnTimer = 1;
    state.energy = 100;
    shieldCooldown = 0;
    resetShip();
    gameRunning = true;
    paused = false;

    menu.classList.add("hidden");
    gameOverMenu.classList.add("hidden");
    pauseMenu.classList.add("hidden");
    hud.classList.remove("hidden");
    gameEl.classList.add("playing");

    applyLevelLook();
    updateHud();
    showBanner(currentLevel().name.toUpperCase(), false);
    observer.emit("gameStarted");
    // гру закрили, поки обирали картку покращення — пропонуємо знову
    if (state.pendingPerk) {
        openPerkChoice(null);
    }
}

function togglePause() {
    if (!gameRunning || choosingPerk) {
        return; // на екрані вибору покращення пауза не потрібна — гра й так стоїть
    }
    paused = !paused;
    pauseMenu.classList.toggle("hidden", !paused);
    gameEl.classList.toggle("playing", !paused);
    gameEl.classList.toggle("frozen", paused); // зупинити CSS-анімації (мерехтіння зір, радар)
    if (paused) {
        banner.classList.remove("show"); // напис рівня не просвічує крізь «ПАУЗА»
        releaseAll(); // відпустити щит і маневр (touch.js), щоб після паузи корабель не летів сам
        saveProgress();
        stopMusic();
        let list = perkSummary();
        document.getElementById("pausePerks").textContent = list ? "Покращення забігу: " + list : "";
    } else {
        initAudio(); // телефон міг "приспати" звук, поки гра була згорнута
        startMusic();
    }
}

// поставити на паузу, якщо гра зараз іде
function autoPause() {
    if (gameRunning && !paused) {
        togglePause();
    }
}

// гру згорнули, заблокували телефон або прийшов дзвінок
document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
        autoPause();
    }
});

// телефон повернули вертикально — зверху з'являється "Поверни телефон", а гра має чекати
window.matchMedia("(orientation: portrait)").addEventListener("change", function (event) {
    if (event.matches && isTouch) {
        autoPause();
    }
});

observer.subscribe("gameOver", function () {
    gameRunning = false;
    gameEl.classList.remove("playing");
    explosion(W / 2, H * 0.5, H * 0.3, ["#ff5b2e", "#ffb02e", "#ffffff"]);
    addShake(25);
    let text = "Рахунок: " + state.score + " · Рекорд: " + Math.max(state.best, state.score) +
        " · Дійшов до: " + currentLevel().name + ", сектор " + state.loop;
    resetProgress();
    document.getElementById("gameOverText").textContent = text;
    setTimeout(function () {
        clearWorld();
        hud.classList.add("hidden");
        banner.classList.remove("show"); // напис рівня не просвічує крізь «КОРАБЕЛЬ ЗНИЩЕНО»
        gameOverMenu.classList.remove("hidden");
    }, 1200);
});

observer.subscribe("levelChanged", function (lvl) {
    showBanner(lvl.name.toUpperCase(), false);
});

// ===== Миша і дотики =====

window.addEventListener("mousemove", function (event) {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
});

// pointerdown — і клік мишкою, і дотик пальцем (будь-яким, навіть коли інший тримає кнопку)
window.addEventListener("pointerdown", function (event) {
    if (event.button !== 0) {
        return; // права кнопка миші — не постріл
    }
    // кнопки меню і екранні кнопки — не постріли
    if (event.target.closest(".overlay") || event.target.closest(".touch-btn")) {
        return;
    }
    // на телефоні "курсор" стрибає туди, куди торкнулись: там з'явиться приціл
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    lastTapTime = performance.now();
    shoot(event.clientX, event.clientY);
    // на телефоні палець "тримає" вогонь, а свайп — ухилення (touch.js)
    if (isTouch && event.pointerType !== "mouse") {
        touchAimStart(event);
    }
});

window.addEventListener("contextmenu", function (event) {
    event.preventDefault();
});

document.getElementById("newGameBtn").onclick = function () {
    startGame(true);
};
continueBtn.onclick = function () {
    startGame(false);
};
document.getElementById("restartBtn").onclick = function () {
    startGame(true);
};
document.getElementById("resumeBtn").onclick = togglePause;
document.getElementById("pauseMenuBtn").onclick = goToMenu;
document.getElementById("overMenuBtn").onclick = goToMenu;

// ===== Головне меню =====

let updateReady = false; // нова версія вже завантажилась, чекає виходу в меню

function inMainMenu() {
    return !menu.classList.contains("hidden");
}

// напис і кнопка «Продовжити» в меню: є збережена гра чи ні
function showMenuInfo() {
    if (hasSave()) {
        loadProgress();
        continueBtn.classList.remove("hidden");
        document.getElementById("menuText").textContent =
            "Збережено: " + currentLevel().name + ", сектор " + state.loop + " · рахунок " + state.score;
    } else {
        continueBtn.classList.add("hidden");
        document.getElementById("menuText").textContent = "Захисти галактику від флоту прибульців";
    }
}

// вийти з паузи або екрана програшу в головне меню (прогрес зберігається)
function goToMenu() {
    if (gameRunning) {
        saveProgress(); // з паузи — зберігаємо, щоб потім «Продовжити»
    }
    gameRunning = false;
    paused = false;
    stopMusic();
    clearWorld();
    releaseAll();
    pauseMenu.classList.add("hidden");
    gameOverMenu.classList.add("hidden");
    hud.classList.add("hidden");
    banner.classList.remove("show");
    gameEl.classList.remove("playing");
    gameEl.classList.remove("frozen");
    observer.emit("menuOpened");
    menu.classList.remove("hidden");
    showMenuInfo();
    applyLevelLook();

    // нова версія вже чекає — показуємо її одразу; інакше перевіряємо, чи не вийшла
    if (updateReady) {
        location.reload();
        return;
    }
    checkForUpdate();
}

// попросити браузер перевірити, чи немає нової версії гри
function checkForUpdate() {
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
        navigator.serviceWorker.getRegistration().then(function (reg) {
            if (reg) {
                reg.update();
            }
        }).catch(function () {});
    }
}

// ===== Запуск сторінки =====

loadBest();
showMenuInfo();
applyLevelLook();
createFarStars();
createStars();
requestAnimationFrame(loop);

// ===== Робота без інтернету (PWA) =====
// service worker працює лише на сайті (https:// або localhost), не з файлу на диску
if ("serviceWorker" in navigator && location.protocol !== "file:") {
    // якщо гру вже раніше відкривали — нова версія може прийти, поки сторінка відкрита
    let hadOldVersion = navigator.serviceWorker.controller !== null;

    navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (!hadOldVersion) {
            return; // найперше відкриття — нічого перезавантажувати
        }
        // у головному меню — одразу показуємо нову версію;
        // у бою, на паузі чи на екрані програшу не перериваємо: оновимось при виході в меню
        if (inMainMenu()) {
            location.reload();
        } else {
            updateReady = true;
        }
    });

    // повернулись у згорнуту гру, а на екрані меню — перевіряємо оновлення
    document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible" && inMainMenu()) {
            checkForUpdate();
        }
    });

    navigator.serviceWorker.register("sw.js");
}
