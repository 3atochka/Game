"use strict";

// ===== Сенсорне керування (телефон / планшет) =====
// Кнопки на екрані лише "натискають" ті самі клавіші, що й клавіатура:
// ЩИТ -> spaceHeld, хрестовина -> keys.left/right/up/down,
// EMP -> useEmp(), II -> togglePause(), ♪ -> toggleMusic().
// Кожен палець обробляється окремо: можна тримати щит і водночас маневрувати.

// телефон або планшет: немає мишки, керують пальцем
let isTouch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;

let touchControls = document.getElementById("touchControls");
let shieldBtn = document.getElementById("shieldBtn");
let empBtn = document.getElementById("empBtn");
let musicBtn = document.getElementById("musicBtn");
let pauseBtn = document.getElementById("pauseBtn");
let dpadButtons = document.querySelectorAll(".dpad-btn");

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

// ----- Хрестовина -----
for (let i = 0; i < dpadButtons.length; i += 1) {
    let btn = dpadButtons[i];
    let dir = btn.dataset.dir; // "up", "down", "left", "right"
    holdButton(btn, function () {
        keys[dir] = true;
    }, function () {
        keys[dir] = false;
    });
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
