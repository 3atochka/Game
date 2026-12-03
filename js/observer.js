"use strict";

// ===== Патерн "Обсервер" (спостерігач) =====
// Частини гри не викликають одна одну напряму.
// Хтось "повідомляє" про подію: observer.emit("назва", дані)
// А всі, хто "підписався": observer.subscribe("назва", функція) — реагують.

let observer = {
    subscribers: {},

    subscribe: function (eventName, callback) {
        if (!this.subscribers[eventName]) {
            this.subscribers[eventName] = [];
        }
        this.subscribers[eventName].push(callback);
    },

    emit: function (eventName, data) {
        let list = this.subscribers[eventName];
        if (!list) {
            return;
        }
        for (let i = 0; i < list.length; i += 1) {
            list[i](data);
        }
    }
};

// Події гри:
// "gameStarted"     — почали гру
// "shot"            — гравець вистрілив
// "enemyHit"        — влучили у ворога
// "enemyDestroyed"  — ворога знищено
// "enemyFired"      — ворог вистрілив
// "playerHit"       — гравця вдарили
// "blocked"         — щит прийняв удар
// "shotDodged"      — гравець ухилився від пострілу
// "dodge"           — ривок-ухилення свайпом (телефон)
// "shieldBroken"    — щит пробито (далі шкода йде в корпус)
// "shieldRestored"  — щит знову заряджений повністю
// "hullChanged"     — змінився стан корпусу
// "itemPicked"      — підібрано предмет ("cell" — батарея, "charge" — енергоячейка)
// "empUsed"         — використали EMP
// "bossAppeared"    — з'явився бос
// "warpStart"       — гіперстрибок на новий рівень
// "levelChanged"    — новий рівень
// "lowHull"         — корпус майже зруйновано (тривога)
// "gameOver"        — гру закінчено
// "menuOpened"      — вийшли в головне меню
// "upgradeBought"   — куплено покращення в Ангарі
