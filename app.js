import { documents as initDocs, approvals, counterparties } from "./data.js";
import {
  createDocRow,
  createDocCard,
  createPartnerCard,
  createModalDetails
} from "./renderer.js";

const docsList = [...initDocs];
let curDir = "all";
let searchQ = "";
let curStatus = "all";
const selectedPrios = new Set();
let viewMode = "table";
let sortCol = "deadline";
let sortAsc = true;
let openedDocId = null;
let lastFocusEl = null;

const tbody = document.getElementById("docs-tbody");
const tableWrap = document.getElementById("table-wrap");
const cardsWrap = document.getElementById("cards-wrap");
const emptyBox = document.getElementById("empty-box");
const loaderBox = document.getElementById("loader-box");
const partnersGrid = document.getElementById("partners-grid");
const toastsWrap = document.getElementById("toasts");

function notify(text) {
  const item = document.createElement("div");
  item.className = "toast";
  item.textContent = text;
  toastsWrap.appendChild(item);
  setTimeout(() => item.remove(), 3200);
}

function countUp(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  const start = parseInt(el.textContent, 10) || 0;
  const startTime = performance.now();

  function tick(now) {
    const p = Math.min((now - startTime) / 250, 1);
    el.textContent = String(Math.round(start + (target - start) * p));
    if (p < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function refreshCounters() {
  countUp("st-total", docsList.length);
  countUp("st-wait", docsList.filter((d) => d.status === "on_approval").length);
  countUp("st-ok", docsList.filter((d) => d.status === "approved").length);
  countUp("st-err", docsList.filter((d) => d.status === "rejected").length);

  document.getElementById("cnt-all").textContent = String(docsList.length);
  document.getElementById("cnt-in").textContent = String(docsList.filter((d) => d.direction === "incoming").length);
  document.getElementById("cnt-out").textContent = String(docsList.filter((d) => d.direction === "outgoing").length);
  document.getElementById("cnt-int").textContent = String(docsList.filter((d) => d.direction === "internal").length);
}

const prioRank = { urgent: 4, high: 3, medium: 2, low: 1 };

function renderDocs() {
  const list = docsList
    .filter((doc) => {
      if (curDir !== "all" && doc.direction !== curDir) return false;
      if (curStatus !== "all" && doc.status !== curStatus) return false;
      if (selectedPrios.size > 0 && !selectedPrios.has(doc.priority)) return false;

      if (searchQ) {
        const q = searchQ.toLowerCase();
        const inTitle = doc.title.toLowerCase().includes(q);
        const inNum = doc.regNumber.toLowerCase().includes(q);
        const inAuth = doc.author.name.toLowerCase().includes(q);
        if (!inTitle && !inNum && !inAuth) return false;
      }
      return true;
    })
    .sort((a, b) => {
      let v1 = a[sortCol];
      let v2 = b[sortCol];
      if (sortCol === "priority") {
        v1 = prioRank[a.priority] || 0;
        v2 = prioRank[b.priority] || 0;
      }
      if (v1 < v2) return sortAsc ? -1 : 1;
      if (v1 > v2) return sortAsc ? 1 : -1;
      return 0;
    });

  tbody.replaceChildren();
  cardsWrap.replaceChildren();

  if (!list.length) {
    tableWrap.hidden = true;
    cardsWrap.hidden = true;
    emptyBox.hidden = false;
    return;
  }

  emptyBox.hidden = true;
  const frag = document.createDocumentFragment();

  if (viewMode === "table") {
    tableWrap.hidden = false;
    cardsWrap.hidden = true;
    list.forEach((d) => frag.appendChild(createDocRow(d)));
    tbody.appendChild(frag);
  } else {
    tableWrap.hidden = true;
    cardsWrap.hidden = false;
    list.forEach((d) => frag.appendChild(createDocCard(d)));
    cardsWrap.appendChild(frag);
  }
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

function setupTheme() {
  const themeSel = document.getElementById("theme-select");
  const colorInp = document.getElementById("accent-input");

  themeSel.value = document.documentElement.getAttribute("data-theme") || "light";

  const savedHex = localStorage.getItem("accent_hex");
  if (savedHex) colorInp.value = savedHex;

  themeSel.addEventListener("change", (e) => {
    const val = e.target.value;
    document.documentElement.setAttribute("data-theme", val);
    localStorage.setItem("theme", val);
    notify("Тема оформления обновлена");
  });

  colorInp.addEventListener("input", (e) => {
    const hex = e.target.value;
    const rgb = hexToRgb(hex);
    document.documentElement.style.setProperty("--accent", hex);
    document.documentElement.style.setProperty("--accent-rgb", rgb);
    localStorage.setItem("accent_hex", hex);
    localStorage.setItem("accent_rgb", rgb);
  });

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
    if (!localStorage.getItem("theme")) {
      const mode = e.matches ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", mode);
      themeSel.value = mode;
    }
  });
}

// Удержание фокуса внутри открытой модалки
function handleFocusTrap(modal, e) {
  if (e.key !== "Tab") return;
  const items = modal.querySelectorAll(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  );
  if (!items.length) return;

  const first = items[0];
  const last = items[items.length - 1];

  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function showModal(bg, box) {
  lastFocusEl = document.activeElement;
  bg.hidden = false;
  document.body.classList.add("no-scroll");
  const first = box.querySelector("input, select, textarea, button");
  if (first) first.focus();
}

function hideModal(bg) {
  bg.hidden = true;
  document.body.classList.remove("no-scroll");
  if (lastFocusEl) lastFocusEl.focus();
}

function checkInput(inp) {
  const errEl = document.getElementById(inp.getAttribute("aria-describedby"));
  if (!errEl) return true;

  const val = inp.value.trim();
  let msg = "";

  if (inp.required && !val) {
    msg = "Заполните это поле";
  } else if (inp.minLength > 0 && val.length < inp.minLength) {
    msg = `Нужно хотя бы ${inp.minLength} симв. (сейчас ${val.length})`;
  } else if (inp.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
    msg = "Некорректный формат email";
  }

  if (msg) {
    inp.classList.add("invalid");
    errEl.textContent = msg;
    return false;
  }

  inp.classList.remove("invalid");
  errEl.textContent = "";
  return true;
}

function initEvents() {
  // Клик по кнопке "Открыть" через делегирование
  document.getElementById("docs-panel").addEventListener("click", (e) => {
    const btn = e.target.closest(".open-doc-btn");
    if (!btn) return;

    const doc = docsList.find((d) => d.id === btn.dataset.id);
    if (!doc) return;

    openedDocId = doc.id;
    document.getElementById("info-modal-title").textContent = `${doc.regNumber}: ${doc.title}`;
    const stages = approvals.filter((a) => a.documentId === doc.id);
    document.getElementById("info-modal-content").replaceChildren(createModalDetails(doc, stages));
    showModal(document.getElementById("info-modal-bg"), document.getElementById("info-modal"));
  });

  // Переключение вкладок мышкой и стрелками
  const tabWrap = document.getElementById("doc-tabs");
  const tabs = Array.from(tabWrap.querySelectorAll('[role="tab"]'));

  function selectTab(tab) {
    tabs.forEach((t) => {
      const active = t === tab;
      t.setAttribute("aria-selected", String(active));
      t.tabIndex = active ? 0 : -1;
    });
    curDir = tab.dataset.dir;
    document.getElementById("docs-panel").setAttribute("aria-labelledby", tab.id);
    renderDocs();
  }

  tabWrap.addEventListener("click", (e) => {
    const btn = e.target.closest('[role="tab"]');
    if (btn) selectTab(btn);
  });

  tabWrap.addEventListener("keydown", (e) => {
    const idx = tabs.indexOf(document.activeElement);
    if (idx === -1) return;

    let next = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = (idx + 1) % tabs.length;
    if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = (idx - 1 + tabs.length) % tabs.length;

    if (next !== null) {
      e.preventDefault();
      tabs[next].focus();
      selectTab(tabs[next]);
    }
  });

  // Аккордеон в сайдбаре
  document.querySelectorAll(".acc-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const isOpen = btn.getAttribute("aria-expanded") === "true";
      const body = document.getElementById(btn.getAttribute("aria-controls"));
      btn.setAttribute("aria-expanded", String(!isOpen));
      body.hidden = isOpen;
    });
  });

  // Мобильное меню
  const menuBtn = document.getElementById("menu-btn");
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("menu-overlay");

  function setMenu(open) {
    sidebar.classList.toggle("open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    overlay.hidden = !open;
  }

  menuBtn.addEventListener("click", () => setMenu(!sidebar.classList.contains("open")));
  overlay.addEventListener("click", () => setMenu(false));

  // Фильтры
  document.getElementById("q-input").addEventListener("input", (e) => {
    searchQ = e.target.value.trim();
    renderDocs();
  });

  document.getElementById("st-select").addEventListener("change", (e) => {
    curStatus = e.target.value;
    renderDocs();
  });

  document.querySelectorAll('input[name="prio"]').forEach((cb) => {
    cb.addEventListener("change", (e) => {
      if (e.target.checked) selectedPrios.add(e.target.value);
      else selectedPrios.delete(e.target.value);
      renderDocs();
    });
  });

  document.querySelectorAll('input[name="view"]').forEach((rb) => {
    rb.addEventListener("change", (e) => {
      viewMode = e.target.value;
      renderDocs();
    });
  });

  document.getElementById("filter-form").addEventListener("reset", () => {
    setTimeout(() => {
      searchQ = "";
      curStatus = "all";
      selectedPrios.clear();
      viewMode = "table";
      renderDocs();
      notify("Фильтры очищены");
    }, 0);
  });

  // Сортировка по колонкам
  document.querySelectorAll(".sort-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const col = btn.dataset.col;
      if (sortCol === col) sortAsc = !sortAsc;
      else {
        sortCol = col;
        sortAsc = true;
      }

      document.querySelectorAll(".sort-arr").forEach((a) => { a.textContent = "↕"; });
      btn.querySelector(".sort-arr").textContent = sortAsc ? "↑" : "↓";
      renderDocs();
    });
  });

  // Модалки
  const infoBg = document.getElementById("info-modal-bg");
  const addBg = document.getElementById("add-modal-bg");

  document.getElementById("close-info-btn").addEventListener("click", () => hideModal(infoBg));
  document.getElementById("btn-info-cancel").addEventListener("click", () => hideModal(infoBg));

  document.getElementById("btn-approve").addEventListener("click", () => {
    const doc = docsList.find((d) => d.id === openedDocId);
    if (doc) {
      doc.status = "approved";
      refreshCounters();
      renderDocs();
      hideModal(infoBg);
      notify(`Документ ${doc.regNumber} согласован`);
    }
  });

  document.getElementById("btn-reject").addEventListener("click", () => {
    const doc = docsList.find((d) => d.id === openedDocId);
    if (doc) {
      doc.status = "rejected";
      refreshCounters();
      renderDocs();
      hideModal(infoBg);
      notify(`Документ ${doc.regNumber} отклонен`);
    }
  });

  document.getElementById("new-doc-btn").addEventListener("click", () => {
    showModal(addBg, document.getElementById("add-modal"));
  });

  document.getElementById("close-add-btn").addEventListener("click", () => hideModal(addBg));
  document.getElementById("btn-add-cancel").addEventListener("click", () => hideModal(addBg));

  [infoBg, addBg].forEach((bg) => {
    bg.addEventListener("click", (e) => {
      if (e.target === bg) hideModal(bg);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!infoBg.hidden) hideModal(infoBg);
      if (!addBg.hidden) hideModal(addBg);
      if (sidebar.classList.contains("open")) setMenu(false);
    }
    if (!infoBg.hidden) handleFocusTrap(document.getElementById("info-modal"), e);
    if (!addBg.hidden) handleFocusTrap(document.getElementById("add-modal"), e);
  });

  // Валидация формы
  const form = document.getElementById("add-form");
  const inputs = form.querySelectorAll("input[required], textarea[required]");

  inputs.forEach((inp) => {
    inp.addEventListener("blur", () => checkInput(inp));
    inp.addEventListener("input", () => {
      if (inp.classList.contains("invalid")) checkInput(inp);
    });
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    let ok = true;
    inputs.forEach((inp) => {
      if (!checkInput(inp)) ok = false;
    });
    if (!ok) return;

    const fd = new FormData(form);
    const dir = fd.get("direction");
    const pref = { incoming: "ВХ", outgoing: "ИСХ", internal: "ВН" };

    const newDoc = {
      id: `DOC-0${docsList.length + 1}`,
      regNumber: `${pref[dir]}-${110 + docsList.length}/26`,
      title: fd.get("title").trim(),
      description: fd.get("description").trim(),
      direction: dir,
      status: "on_approval",
      priority: fd.get("priority"),
      createdAt: new Date().toISOString(),
      deadline: new Date(fd.get("deadline")).toISOString(),
      author: {
        id: "u-new",
        name: fd.get("authorName").trim(),
        department: "Общий отдел",
        email: fd.get("authorEmail").trim()
      },
      tags: ["Новое", "ЭДО"]
    };

    docsList.unshift(newDoc);
    form.reset();
    hideModal(addBg);
    refreshCounters();
    renderDocs();
    notify(`Добавлен документ ${newDoc.regNumber}`);
  });
}

// Инициализация
setupTheme();
initEvents();

const pFrag = document.createDocumentFragment();
counterparties.slice(0, 6).forEach((c) => pFrag.appendChild(createPartnerCard(c)));
partnersGrid.replaceChildren(pFrag);

tableWrap.hidden = true;
loaderBox.hidden = false;

setTimeout(() => {
  loaderBox.hidden = true;
  refreshCounters();
  renderDocs();
}, 400);