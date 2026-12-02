(() => {

const KEY = "live_manual_panel_v1";
const CHANNEL_NAME = "live_manual_panel";

const defaults = {
    gifts: [
        { name: "Gül", price: 0.25 },
        { name: "Parfüm", price: 5 },
        { name: "Elle Kalp", price: 25 }
    ],
    events: [],
    comboRose: {
        viewer: "",
        count: 0
    },
    goals: [
        { name: "ARTIR 1", value: 0 },
        { name: "ARTIR 5", value: 0 },
        { name: "ARTIR 25", value: 0 },
        { name: "ARTIR 250", value: 0 },
        { name: "ARTIR 7500", value: 0 }
    ]
};

const clone = obj => JSON.parse(JSON.stringify(obj));

function normalizeKey(str) {
    return String(str ?? "").trim().toLocaleLowerCase("tr-TR");
}

function load() {
    try {
        const raw = JSON.parse(localStorage.getItem(KEY) || "null");
        if (!raw || typeof raw !== "object") return clone(defaults);

        const rawCombo = raw.comboRose && typeof raw.comboRose === "object"
            ? raw.comboRose
            : clone(defaults.comboRose);

        return {
            gifts: Array.isArray(raw.gifts) && raw.gifts.length ? raw.gifts : clone(defaults.gifts),
            events: Array.isArray(raw.events) ? raw.events : [],
            comboRose: {
                viewer: String(rawCombo.viewer ?? "").trim(),
                count: Math.max(0, parseInt(rawCombo.count, 10) || 0)
            },
            goals: Array.isArray(raw.goals) && raw.goals.length ? raw.goals : clone(defaults.goals)
        };
    } catch {
        return clone(defaults);
    }
}

let state = load();

function broadcast(payload) {
    try {
        const channel = new BroadcastChannel(CHANNEL_NAME);
        channel.postMessage(payload);
        channel.close();
    } catch {}
}

function save({ rerenderControl = true, pulseTotal = true } = {}) {
    localStorage.setItem(KEY, JSON.stringify(state));
    broadcast({ type: "STATE_UPDATE", state });
    renderScreen({ pulseTotal });
    if (rerenderControl) {
        renderControl();
    }
}

function money(value) {
    return Number(value || 0).toLocaleString("tr-TR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function totals() {
    return state.events.reduce((sum, e) => sum + e.qty * e.price, 0);
}

function counts() {
    return state.events.reduce((sum, e) => sum + e.qty, 0);
}

function supporters() {
    const map = new Map();
    state.events.forEach(e => {
        const key = normalizeKey(e.viewer);
        if (key && !map.has(key)) {
            map.set(key, e.viewer.trim());
        }
    });
    return [...map.values()];
}

function leaderboard() {
    const values = new Map();

    state.events.forEach(e => {
        const key = normalizeKey(e.viewer);
        if (!key) return;
        const current = values.get(key) || { label: e.viewer.trim(), total: 0 };
        current.total += e.qty * e.price;
        values.set(key, current);
    });

    const top = [...values.values()].sort((a, b) => b.total - a.total)[0];
    return top ? top.label : "Henüz yok";
}

function roseLeader() {
    const manualViewer = String(state.comboRose?.viewer ?? "").trim();
    const manualCount = Math.max(0, parseInt(state.comboRose?.count, 10) || 0);

    if (manualViewer && manualCount > 0) {
        return `${manualViewer} (${manualCount})`;
    }
    if (manualViewer) {
        return manualViewer;
    }

    const values = new Map();

    state.events
        .filter(e => normalizeKey(e.gift) === "gül")
        .forEach(e => {
            const key = normalizeKey(e.viewer);
            if (!key) return;
            const current = values.get(key) || { label: e.viewer.trim(), qty: 0 };
            current.qty += e.qty;
            values.set(key, current);
        });

    const top = [...values.values()].sort((a, b) => b.qty - a.qty)[0];
    return top ? top.label : "Henüz yok";
}

function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c]));
}

function triggerPulse(el, className = "is-updated") {
    if (!el) return;
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
}


/* YAYIN EKRANI */

function renderScreen({ pulseTotal = false } = {}) {
    const $ = id => document.getElementById(id);
    if (!$("total")) return;

    const bestGiftLabel = leaderboard();
    const bestRoseLabel = roseLeader();

    $("total").textContent = money(totals());
    $("bestGift").textContent = bestGiftLabel;
    $("bestGift").title = bestGiftLabel;
    $("bestRose").textContent = bestRoseLabel;
    $("bestRose").title = bestRoseLabel;

    if (pulseTotal) {
        triggerPulse($("totalBox"));
    }

    const sums = {};
    state.events.forEach(e => {
        sums[e.gift] = (sums[e.gift] || 0) + e.qty * e.price;
    });

    $("breakdown").innerHTML =
        Object.entries(sums).map(([name, value]) => `
            <div class="gift-line">
                <span>${esc(name)}</span>
                <b>${money(value)} TL</b>
            </div>
        `).join("")
        || '<div class="gift-line">Henüz hediye eklenmedi</div>';

    $("goals").innerHTML =
        state.goals.map(g => `
            <div class="goal-chip">
                <span>${esc(g.name)}</span>
                <strong>${g.value}</strong>
            </div>
        `).join("");
}


/* KONTROL PANELİ */

function renderControl({ preserveSelection = true } = {}) {
    const $ = id => document.getElementById(id);
    if (!$("gift")) return;

    const prevGiftIdx = preserveSelection ? +$("gift").value || 0 : 0;
    const safeIdx = Math.min(Math.max(0, prevGiftIdx), Math.max(0, state.gifts.length - 1));

    $("gift").innerHTML = state.gifts.map((g, i) => `
        <option value="${i}" ${i === safeIdx ? "selected" : ""}>
            ${esc(g.name)}
        </option>
    `).join("");

    if (!preserveSelection && state.gifts[safeIdx] && $("price")) {
        $("price").value = state.gifts[safeIdx].price;
    }

    if ($("recentViewers")) {
        $("recentViewers").innerHTML = supporters()
            .map(name => `<option value="${esc(name)}"></option>`)
            .join("");
    }

    if ($("comboRoseViewer")) {
        $("comboRoseViewer").value = state.comboRose?.viewer || "";
    }
    if ($("comboRoseCount")) {
        $("comboRoseCount").value = state.comboRose?.count ? state.comboRose.count : "";
    }

    $("giftEditor").innerHTML =
        state.gifts.map((g, i) => `
            <div class="gift-edit">
                <span>${esc(g.name)}</span>
                <input
                    type="number"
                    min="0"
                    step=".01"
                    data-price="${i}"
                    value="${g.price}"
                >
            </div>
        `).join("");

    $("controlTotal").textContent = money(totals()) + " TL";
    $("giftCount").textContent = counts();
    $("viewerCount").textContent = supporters().length;

    if ($("undoLast")) {
        $("undoLast").disabled = state.events.length === 0;
    }

    $("history").innerHTML =
        state.events.slice().reverse().slice(0, 20)
        .map(e => `
            <div class="history-row">
                <span>
                    <b>${esc(e.viewer)}</b>
                    · ${esc(e.gift)} × ${e.qty}
                </span>
                <b>${money(e.qty * e.price)} TL</b>
            </div>
        `).join("")
        || '<div class="empty">Henüz işlem yok.</div>';

    $("goalButtons").innerHTML =
        state.goals.map((g, i) => `
            <button type="button" data-goal="${i}">
                ${esc(g.name)} +1
            </button>
        `).join("");
}


/* YAYIN EKRANINI BAŞLAT */

function startScreen() {
    renderScreen({ pulseTotal: false });

    try {
        const channel = new BroadcastChannel(CHANNEL_NAME);
        channel.postMessage({ type: "SCREEN_READY" });
        channel.onmessage = e => {
            if (e.data && e.data.type === "STATE_UPDATE" && e.data.state) {
                state = e.data.state;
                renderScreen({ pulseTotal: true });
            }
        };
    } catch {}

    window.addEventListener("storage", e => {
        if (e.key === KEY) {
            state = load();
            renderScreen({ pulseTotal: true });
        }
    });
}


/* KONTROL PANELİNİ BAŞLAT */

function startControl() {
    renderControl({ preserveSelection: false });

    const statusEl = document.getElementById("syncStatus");
    function setConnected(connected) {
        if (!statusEl) return;
        statusEl.classList.toggle("is-connected", connected);
        statusEl.lastChild.textContent = connected ? " Ekran bağlı" : " Yerel bağlantı";
    }

    try {
        const channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = e => {
            if (e.data && e.data.type === "SCREEN_READY") {
                setConnected(true);
                channel.postMessage({ type: "STATE_UPDATE", state });
            }
        };
    } catch {}

    const giftSelect = document.getElementById("gift");
    const priceInput = document.getElementById("price");
    const qtyInput = document.getElementById("qty");
    const viewerInput = document.getElementById("viewer");

    giftSelect.addEventListener("change", e => {
        const selected = state.gifts[+e.target.value];
        if (selected && priceInput) {
            priceInput.value = selected.price;
        }
    });

    /* HIZLI ADET BUTONLARI */
    document.querySelectorAll("[data-qty]").forEach(btn => {
        btn.addEventListener("click", () => {
            const val = Math.max(1, parseInt(btn.dataset.qty, 10) || 1);
            if (qtyInput) {
                qtyInput.value = val;
            }
        });
    });

    /* HEDİYE EKLE (FORM SUBMIT / ENTER) */
    const giftForm = document.getElementById("giftForm");
    function handleAddGift(e) {
        if (e) e.preventDefault();

        const viewer = viewerInput.value.trim() || "Anonim";
        const gift = state.gifts[+giftSelect.value];
        if (!gift) return;

        const qty = Math.max(1, parseInt(qtyInput.value, 10) || 1);
        const price = Math.max(0, parseFloat(priceInput.value) || 0);

        state.events.push({
            viewer,
            gift: gift.name,
            qty,
            price,
            time: Date.now()
        });

        viewerInput.value = "";
        qtyInput.value = 1;
        viewerInput.focus();
        save();
    }

    if (giftForm) {
        giftForm.addEventListener("submit", handleAddGift);
    } else {
        document.getElementById("addGift").onclick = handleAddGift;
    }

    /* EN ÇOK KOMBO GÜL GÜNCELLE */
    const comboRoseForm = document.getElementById("comboRoseForm");
    function handleSaveComboRose(e) {
        if (e) e.preventDefault();

        const comboViewerInput = document.getElementById("comboRoseViewer");
        const comboCountInput = document.getElementById("comboRoseCount");

        const viewer = comboViewerInput ? comboViewerInput.value.trim() : "";
        const count = comboCountInput ? Math.max(0, parseInt(comboCountInput.value, 10) || 0) : 0;

        state.comboRose = { viewer, count };
        save();
    }

    if (comboRoseForm) {
        comboRoseForm.addEventListener("submit", handleSaveComboRose);
    } else if (document.getElementById("saveComboRose")) {
        document.getElementById("saveComboRose").onclick = handleSaveComboRose;
    }

    /* HIZLI HEDEF ARTIR */
    document.getElementById("goalButtons").addEventListener("click", e => {
        const button = e.target.closest("[data-goal]");
        if (!button) return;

        const goal = state.goals[+button.dataset.goal];
        if (!goal) return;

        goal.value += 1;
        save();
    });

    /* MANUEL HEDEF EKLE */
    const goalForm = document.getElementById("goalForm");
    function handleAddGoal(e) {
        if (e) e.preventDefault();

        const goalNameInput = document.getElementById("goalName");
        const goalAmountInput = document.getElementById("goalAmount");
        const rawName = goalNameInput.value.trim();
        const name = rawName || "HEDEF";
        const amount = Math.max(1, parseInt(goalAmountInput.value, 10) || 1);

        let goal = state.goals.find(g => normalizeKey(g.name) === normalizeKey(name));
        if (!goal) {
            goal = { name, value: 0 };
            state.goals.push(goal);
        }

        goal.value += amount;
        save();
    }

    if (goalForm) {
        goalForm.addEventListener("submit", handleAddGoal);
    } else {
        document.getElementById("addGoal").onclick = handleAddGoal;
    }

    /* HEDİYE FİYATLARINI KAYDET */
    document.getElementById("savePrices").onclick = () => {
        document.querySelectorAll("[data-price]").forEach(input => {
            const idx = +input.dataset.price;
            if (state.gifts[idx]) {
                state.gifts[idx].price = Math.max(0, parseFloat(input.value) || 0);
            }
        });

        const selected = state.gifts[+giftSelect.value];
        if (selected && priceInput) {
            priceInput.value = selected.price;
        }

        save();
    };

    /* SON İŞLEMİ GERİ AL */
    const undoBtn = document.getElementById("undoLast");
    if (undoBtn) {
        undoBtn.onclick = () => {
            if (!state.events.length) return;
            state.events.pop();
            save();
        };
    }

    /* YAYINI SIFIRLA */
    document.getElementById("reset").onclick = () => {
        if (confirm("Yayın verileri sıfırlansın mı?")) {
            state.events = [];
            state.comboRose = { viewer: "", count: 0 };
            state.goals.forEach(g => {
                g.value = 0;
            });
            save();
        }
    };
}

window.LivePanel = {
    startScreen,
    startControl
};

})();
