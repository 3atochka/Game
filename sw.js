"use strict";

// ===== Service worker: гра працює без інтернету =====
// При першому відкритті зберігає всі файли гри в кеш телефона.
// Далі файли беруться з кешу — гра запускається навіть у режимі польоту.
//
// ВАЖЛИВО: після КОЖНОЇ зміни в грі збільш номер версії нижче (v1 -> v2 ...).
// Інакше телефон і далі показуватиме стару версію з кешу.
// Якщо додаєш новий файл (картинку, скрипт) — допиши його і в список FILES.

const VERSION = "v19";
const CACHE = "star-hunter-" + VERSION;

const FILES = [
    "./",
    "index.html",
    "style.css",
    "manifest.json",

    "js/observer.js",
    "js/save.js",
    "js/settings.js",
    "js/upgrades.js",
    "js/sound.js",
    "js/levels.js",
    "js/effects.js",
    "js/enemies.js",
    "js/player.js",
    "js/mechanics.js",
    "js/perks.js",
    "js/touch.js",
    "js/hints.js",
    "js/main.js",

    "fonts/fonts.css",
    "fonts/orbitron-latin-wght-normal.woff2",
    "fonts/exo-2-cyrillic-wght-normal.woff2",
    "fonts/exo-2-latin-wght-normal.woff2",

    // Великі іконки (192/512, для iPhone) сюди не входять: їх бере сама система
    // в момент встановлення на головний екран, а в кеші вони лише зайві ~780 КБ при кожному оновленні.
    "icons/favicon.png",

    "img/bg/level1.webp",
    "img/bg/level2.webp",
    "img/bg/level3.webp",
    "img/cockpit/cannon.webp",
    "img/cockpit/frame.webp",
    "img/enemies/asteroid-1.webp",
    "img/enemies/asteroid-2.webp",
    "img/enemies/asteroid-3.webp",
    "img/enemies/boss.webp",
    "img/enemies/fighter.webp",
    "img/enemies/ufo.webp",
    "img/items/battery.webp",
    "img/items/crystal.webp",
    "img/items/charge.svg",
    "img/enemies/kamikaze.svg",
    "img/enemies/bigrock.webp",
    "img/enemies/carrier.webp",
    "img/enemies/driller.webp",
    "img/enemies/drill.webp",
    "img/planets/alien.webp",
    "img/planets/earth.webp",
    "img/planets/gas-giant.webp",
    "img/planets/moon.webp"
];

// 1. Встановлення: завантажуємо і зберігаємо всі файли
self.addEventListener("install", function (event) {
    event.waitUntil(
        caches.open(CACHE).then(function (cache) {
            // Кожен файл беремо з позначкою версії (?v=v3) і повз кеш браузера.
            // GitHub Pages тримає копії файлів на своїх серверах до 10 хвилин:
            // без позначки нова версія могла б зберегти СТАРІ файли.
            return Promise.all(FILES.map(function (file) {
                let fresh = file + (file.includes("?") ? "&" : "?") + "v=" + VERSION;
                return fetch(fresh, { cache: "reload" }).then(function (response) {
                    if (!response.ok) {
                        throw new Error("Не вдалося завантажити " + file);
                    }
                    return cache.put(file, response); // зберігаємо під звичайною адресою
                });
            }));
        }).then(function () {
            return self.skipWaiting(); // нова версія вмикається одразу, не чекаючи
        })
    );
});

// 2. Активація: видаляємо кеші старих версій
self.addEventListener("activate", function (event) {
    event.waitUntil(
        caches.keys().then(function (names) {
            let old = names.filter(function (name) {
                return name.startsWith("star-hunter-") && name !== CACHE;
            });
            return Promise.all(old.map(function (name) {
                return caches.delete(name);
            }));
        }).then(function () {
            return self.clients.claim();
        })
    );
});

// 3. Запити: спершу кеш, якщо файлу там немає — інтернет (і зберегти на майбутнє)
self.addEventListener("fetch", function (event) {
    let request = event.request;
    // лише звичайні завантаження файлів нашого сайту
    if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
        return;
    }
    event.respondWith(
        // шукаємо лише у СВОЄМУ кеші: файли старої і нової версії не змішаються
        caches.open(CACHE).then(function (cache) {
            return cache.match(request, { ignoreSearch: true });
        }).then(function (cached) {
            if (cached) {
                return cached;
            }
            return fetch(request).then(function (response) {
                if (response.ok) {
                    let copy = response.clone();
                    caches.open(CACHE).then(function (cache) {
                        cache.put(request, copy);
                    });
                }
                return response;
            }).catch(function () {
                // немає ні кешу, ні інтернету: для сторінки віддаємо головну
                if (request.mode === "navigate") {
                    return caches.open(CACHE).then(function (cache) {
                        return cache.match("index.html");
                    });
                }
                return Response.error();
            });
        })
    );
});
