"use strict";

// ===== Візуальні ефекти: вибухи, іскри, написи, тряска екрана =====
// Ефект — це div, який JS створює, а CSS-анімація "розлітається" і зникає.

let fxLayer = document.getElementById("fx");
let shake = 0;

// ----- Бюджет частинок -----
// Кожна іскра і клуб диму — окремий елемент сторінки. EMP за один кадр підриває всіх ворогів
// і без обмеження створював ~450 елементів — гра на мить завмирала.
// Тому частинок на екрані не більше ліміту, а кожен новий вибух бере щонайбільше половину вільного місця.
function fxLimit() {
    return isTouch ? 120 : 240; // isTouch — у touch.js
}

function fxRoom() {
    return Math.max(0, fxLimit() - fxLayer.childElementCount);
}

// створити div-ефект у точці (x, y); після анімації він сам видаляється
function spawnFx(className, x, y, vars) {
    let el = document.createElement("div");
    el.className = className;
    el.style.left = x + "px";
    el.style.top = y + "px";
    for (let name in vars) {
        el.style.setProperty(name, vars[name]);
    }
    el.addEventListener("animationend", function () {
        el.remove();
    });
    fxLayer.append(el);
    return el;
}

function explosion(x, y, size, colors) {
    size = Math.min(size, H * 0.4);
    spawnFx("boom", x, y, { "--r": size * 2.4 + "px", "--c": colors[0] });
    spawnFx("ring-fx", x, y, { "--r": size * 4 + "px", "--c": colors[0] });

    // вогняні іскри
    let count = Math.min(36, 14 + Math.round(size * 0.25));
    if (isTouch) {
        count = Math.round(count / 2); // на телефоні іскор удвічі менше
    }
    count = Math.min(count, Math.max(4, Math.floor(fxRoom() / 2))); // бюджет частинок
    for (let i = 0; i < count; i += 1) {
        let angle = Math.random() * Math.PI * 2;
        let dist = rand(size * 0.6, size * 2.2);
        spawnFx("spark", x, y, {
            "--dx": Math.cos(angle) * dist + "px",
            "--dy": Math.sin(angle) * dist + "px",
            "--s": rand(3, 4 + size * 0.08) + "px",
            "--c": colors[i % colors.length],
            "--t": rand(0.4, 0.9) + "s"
        });
    }
    // дим
    let smokeCount = Math.min(isTouch ? 3 : 6, Math.floor(fxRoom() / 6));
    for (let i = 0; i < smokeCount; i += 1) {
        let angle = Math.random() * Math.PI * 2;
        let dist = rand(size * 0.2, size * 0.8);
        spawnFx("smoke", x, y, {
            "--dx": Math.cos(angle) * dist + "px",
            "--dy": Math.sin(angle) * dist + "px",
            "--s": rand(size * 0.4, size * 0.9) + "px",
            "--t": rand(0.8, 1.3) + "s"
        });
    }
}

function sparks(x, y, color, count) {
    if (isTouch) {
        count = Math.ceil(count / 2);
    }
    count = Math.min(count, fxRoom()); // бюджет частинок
    for (let i = 0; i < count; i += 1) {
        let angle = Math.random() * Math.PI * 2;
        let dist = rand(20, 70);
        spawnFx("spark", x, y, {
            "--dx": Math.cos(angle) * dist + "px",
            "--dy": Math.sin(angle) * dist + "px",
            "--s": rand(2, 5) + "px",
            "--c": color,
            "--t": rand(0.2, 0.45) + "s"
        });
    }
}

function shockwave(x, y, maxR, color) {
    spawnFx("ring-fx", x, y, { "--r": maxR * 2 + "px", "--c": color });
}

function popup(x, y, text, color) {
    let el = spawnFx("popup", x, y, { "--c": color });
    el.textContent = text;
}

function addShake(amount) {
    shake = Math.min(25, shake + amount);
}

// перезапуск CSS-анімації: прибрати клас і додати знову
function restartClass(el, className) {
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
}

// червоний спалах по краях — гравця вдарили
function flashDanger() {
    restartClass(document.getElementById("hurt"), "show");
}

// білий спалах — EMP, гіперстрибок
function flashWhite() {
    restartClass(document.getElementById("flash"), "show");
}

function updateEffects(dt) {
    shake *= 0.88;
    // тривога, коли корпус майже зруйновано
    let lowHull = gameRunning && state.hull < 30;
    document.getElementById("alarm").classList.toggle("on", lowHull);
}

function drawEffects() {
    let el = document.getElementById("shake");
    if (shake > 0.5) {
        el.style.transform = "translate(" + rand(-shake, shake) + "px, " + rand(-shake, shake) + "px)";
    } else {
        el.style.transform = "";
    }
}
