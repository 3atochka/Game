"use strict";

// ===== Сенсорне керування (телефон / планшет) =====
// Тримаєш палець на екрані — гармати б'ють чергою туди, де палець (приціл їде за ним).
// Швидкий свайп — корабель робить ривок-ухилення в той бік і плавно повертається в центр.
// Кнопки: ЩИТ -> spaceHeld (як пробіл), EMP -> useEmp(), II -> togglePause(), ♪ -> toggleMusic().
// Кожен палець обробляється окремо: можна тримати щит і водночас свайпати іншим пальцем.

// телефон або планшет: немає мишки, керують пальцем
let isTouch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;

let touchControls = document.getElementById("touchControls");
let shieldBtn = document.getElementById("shieldBtn");
let empBtn = document.getElementById("empBtn");
let musicBtn = document.getElementById("musicBtn");
let pauseBtn = document.getElementById("pauseBtn");

// кнопка, яку треба ТРИМАТИ: onDown — палець торкнувся, onUp — відпустив
function holdButton(btn, onDown, onUp) {
    btn.addEventListener("pointerdown", function (event) {
        event.preventDefault(); // без "кліку мишкою" після дотику — це не постріл
        // палець "прив'язується" до кнопки: навіть якщо з'їде вбік, ми дізнаємось, коли його прибрали
        btn.setPointerCapture(event.pointerId);
        btn.classList.add("pressed");
        onDown();
    });

    function release() {
        if (btn.classList.contains("pressed")) {
            btn.classList.remove("pressed");
            onUp();
        }
    }

    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointercancel", release);
    btn.addEventListener("lostpointercapture", release);
}

// кнопка, яку треба просто НАТИСНУТИ
function tapButton(btn, action) {
    btn.addEventListener("pointerdown", function (event) {
        event.preventDefault();
        restartClass(btn, "pressed");
        setTimeout(function () {
            btn.classList.remove("pressed");
        }, 120);
        action();
    });
}

// ----- Щит -----
holdButton(shieldBtn, function () {
    spaceHeld = true;
}, function () {
    spaceHeld = false;
});

// ----- Вогонь утриманням і свайп-ухилення -----

const SWIPE_MIN = 60;       // px: коротший рух — це не свайп, а прицілювання
const SWIPE_TIME = 400;     // мс: повільніший рух — теж прицілювання
const DODGE_SPEED = 3.5;    // швидкість ривка (звичайний маневр — до 1.5)
const DODGE_RETURN = 5;     // наскільки сильно корабль тягне назад у центр

let aims = {};              // пальці, що зараз на екрані: id -> {x, y, startX, startY, startTime}
let lastAimId = null;       // за яким пальцем їде приціл

// палець торкнувся космосу (викликає main.js, кнопки сюди не потрапляють)
function touchAimStart(event) {
    aims[event.pointerId] = {
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        startTime: performance.now()
    };
    lastAimId = event.pointerId;
}

window.addEventListener("pointermove", function (event) {
    let aim = aims[event.pointerId];
    if (aim) {
        aim.x = event.clientX;
        aim.y = event.clientY;
    }
});

function touchAimEnd(event) {
    let aim = aims[event.pointerId];
    if (!aim) {
        return;
    }
    delete aims[event.pointerId];
    if (lastAimId === event.pointerId) {
        lastAimId = null;
    }
    // швидкий довгий рух — свайп
    let dx = aim.x - aim.startX;
    let dy = aim.y - aim.startY;
    let time = performance.now() - aim.startTime;
    if (time < SWIPE_TIME && Math.sqrt(dx * dx + dy * dy) > SWIPE_MIN) {
        dodge(dx, dy);
    }
}

window.addEventListener("pointerup", touchAimEnd);
window.addEventListener("pointercancel", touchAimEnd);

// ривок у бік свайпу (переважний напрямок: вліво/вправо або вгору/вниз)
function dodge(dx, dy) {
    if (!gameRunning || paused) {
        return;
    }
    if (Math.abs(dx) > Math.abs(dy)) {
        ship.vx = Math.sign(dx) * DODGE_SPEED;
    } else {
        ship.vy = Math.sign(dy) * DODGE_SPEED * 0.6; // по вертикалі місця менше
    }
    observer.emit("dodge");
}

// кожен кадр (викликає updatePlayer): черга по пальцю і повернення корабля в центр
function updateTouch(dt) {
    let aim = lastAimId !== null ? aims[lastAimId] : null;
    if (aim) {
        mouse.x = aim.x;
        mouse.y = aim.y;
        lastTapTime = performance.now(); // приціл видно, поки палець на екрані
        shoot(aim.x, aim.y);             // shoot сам чекає перезарядки — виходить черга
    }
    // "пружина": після ривка корабль плавно повертається в центр
    ship.vx -= ship.x * DODGE_RETURN * dt;
    ship.vy -= ship.y * DODGE_RETURN * dt;
}

// ----- EMP, пауза, музика -----
tapButton(empBtn, useEmp);

// togglePause описана в main.js, який завантажується ПІСЛЯ цього файлу,
// тому викликаємо її через функцію-обгортку (на момент натискання вона вже є)
tapButton(pauseBtn, function () {
    togglePause(); // кнопки відпускає сама togglePause()
});

tapButton(musicBtn, function () {
    toggleMusic();
    musicBtn.classList.toggle("off", !audio.musicOn);
});

// відпустити всі кнопки (пауза, вікно втратило фокус, кінець гри)
function releaseAll() {
    spaceHeld = false;
    aims = {};
    lastAimId = null;
    keys.left = false;
    keys.right = false;
    keys.up = false;
    keys.down = false;
    let pressed = touchControls.querySelectorAll(".pressed");
    for (let i = 0; i < pressed.length; i += 1) {
        pressed[i].classList.remove("pressed");
    }
}

window.addEventListener("blur", releaseAll);

// ----- EMP світиться, коли кристалів достатньо -----
function updateEmpButton() {
    empBtn.classList.toggle("ready", state.crystals >= EMP_COST);
}

observer.subscribe("itemPicked", updateEmpButton);
observer.subscribe("empUsed", updateEmpButton);

// ----- Кнопки видно лише на телефоні і лише під час гри -----
observer.subscribe("gameStarted", function () {
    if (isTouch) {
        touchControls.classList.remove("hidden");
    }
    musicBtn.classList.toggle("off", !audio.musicOn);
    updateEmpButton();
});

observer.subscribe("gameOver", function () {
    releaseAll();
    touchControls.classList.add("hidden");
});
