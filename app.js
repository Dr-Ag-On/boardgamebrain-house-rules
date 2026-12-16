"use strict";

const storageKey = "boardgamebrain.variants.v1";
const seed = [
  {
    id: "seed-fcm-wages", game: "FCM", type: "meta胜场加成", title: "T5 起额外工资",
    body: "从T5，每轮额外支付工资3*n元，每次可解雇m个员工抵扣3m元",
    notes: "n为净胜场-1，下同",
  },
  {
    id: "seed-ares-money", game: "阿瑞斯探险队", type: "meta胜场加成", title: "净胜场与初始金钱",
    body: "初始金钱，-2n", notes: "",
  },
  {
    id: "seed-ares-action", game: "阿瑞斯探险队", type: "游戏规则变体", title: "行动选取与升级卡牌",
    body: "类似波多黎各行动选取规则，同时当行动卡累计奖励金钱>=2时，可选择使用任意（无论自己当前是否存在已升级行动卡牌）版本该行动的升级卡牌，替代拿去奖励金钱。",
    notes: "",
  },
  {
    id: "seed-ares-corporation", game: "阿瑞斯探险队", type: "游戏规则变体", title: "初始企业三选二",
    body: "初始企业变为发三张，选取两张，初始金钱-42", notes: "",
  },
];

const get = (id) => document.getElementById(id);
const fields = ["game", "type", "title", "body", "notes"];
const ruleStatuses = ["常用", "试跑中", "备选"];
const search = get("search");
const gameFilter = get("game-filter");
const resetFilters = get("reset-filters");
const status = get("status");
const results = get("results");
const detail = get("detail");
const editor = get("editor");
const confirmation = get("confirm-delete");
const form = get("variant-form");
let editId;
let variants = [];

function showError(id, message = "") {
  const element = get(id);
  element.textContent = message;
  element.hidden = !message;
}

function load() {
  const saved = localStorage.getItem(storageKey);
  if (saved === null) {
    localStorage.setItem(storageKey, JSON.stringify(seed));
    return seed;
  }

  const records = JSON.parse(saved);
  if (!Array.isArray(records) || records.some((record) =>
    !record || typeof record.id !== "string" ||
    fields.some((field) => typeof record[field] !== "string")
  )) {
    throw new Error("Invalid variant data");
  }
  return records;
}

function update(transform, errorId) {
  try {
    const next = transform(load());
    localStorage.setItem(storageKey, JSON.stringify(next));
    variants = next;
    return true;
  } catch {
    showError(errorId, "无法写入浏览器存储，变体未更新。请检查浏览器的站点存储设置。");
    return false;
  }
}

function options(element, values) {
  element.replaceChildren(...values.map((value) => new Option(value, value)));
}

function ruleSummary(record) {
  if (record.summary) return record.summary;

  return record.body
    .replace(/^n 为本游戏的净胜场。/u, "")
    .replace(/\bn(?=\s*[-−]\s*1)/gu, "净胜场")
    .trim();
}

function render(message = "", selectedGame = gameFilter.value) {
  const games = [...new Set(variants.map(({ game }) => game))];
  options(gameFilter, ["", ...games]);
  gameFilter.options[0].textContent = "全部游戏";
  gameFilter.value = games.includes(selectedGame) ? selectedGame : "";
  options(get("games"), games);
  options(get("types"), [...new Set(variants.map(({ type }) => type))]);

  const terms = search.value.trim().toLowerCase().split(/\s+/u).filter(Boolean);
  resetFilters.hidden = !search.value && !gameFilter.value;
  const groups = new Map();
  let count = 0;
  for (const variant of variants) {
    if (gameFilter.value && variant.game !== gameFilter.value) continue;
    const searchable = [...fields.map((field) => variant[field]), variant.summary, variant.ruleStatus]
      .join("\n").toLowerCase();
    if (!terms.every((term) => searchable.includes(term))) continue;

    if (!groups.has(variant.game)) groups.set(variant.game, []);
    groups.get(variant.game).push(variant);
    count++;
  }

  status.textContent = [message, `${groups.size} 款游戏 · ${count} 条变体`].filter(Boolean).join("。");
  results.replaceChildren();
  for (const [game, records] of groups) {
    const section = document.createElement("section");
    section.className = "game-group";
    const heading = document.createElement("div");
    heading.className = "game-heading";
    const name = document.createElement("h2");
    name.textContent = game;
    const total = document.createElement("span");
    total.className = "meta";
    total.textContent = `${records.length} 条`;
    heading.append(name, total);

    const list = document.createElement("ul");
    list.className = "variant-list";
    const order = (record) => record.ruleStatus === "常用" ? 0 : 1;
    for (const record of records.sort((first, second) => order(first) - order(second))) {
      const row = get("row-template").content.cloneNode(true);
      row.querySelector(".variant-title").textContent = record.title;
      row.querySelector(".type").textContent = record.type;
      row.querySelector(".variant-summary").textContent = ruleSummary(record);
      const marker = row.querySelector(".rule-status");
      marker.textContent = record.ruleStatus || "未标记";
      marker.dataset.status = record.ruleStatus || "";
      const button = row.querySelector("button");
      button.dataset.id = record.id;
      button.addEventListener("click", () => view(record));
      list.append(row);
    }
    section.append(heading, list);
    results.append(section);
  }

  if (!count) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = variants.length
      ? "没有找到匹配的变体。试试其他关键词或切换游戏。"
      : "还没有变体。点「新增变体」记下第一条村规。";
    results.append(empty);
  }
}

function view(record) {
  get("detail-title").textContent = record.title;
  get("detail-meta").textContent = `${record.game} · ${record.type} · ${record.ruleStatus || "未标记"}`;
  get("detail-body").textContent = record.body;
  get("detail-notes").textContent = record.notes;
  get("notes").hidden = !record.notes;
  get("edit").onclick = () => {
    openEditor(record);
  };
  get("delete").onclick = () => {
    get("confirm-message").textContent = `删除「${record.title}」后无法恢复。`;
    showError("delete-error");
    get("confirm").onclick = () => {
      if (!update((records) => records.filter(({ id }) => id !== record.id), "delete-error")) return;
      confirmation.close();
      detail.close();
      render("已删除变体");
      get("add").focus();
    };
    confirmation.showModal();
  };
  detail.showModal();
}

function openEditor(record) {
  form.reset();
  showError("form-error");
  editId = record?.id;
  get("editor-title").textContent = record ? "编辑变体" : "新增变体";
  for (const field of fields) {
    form.elements[field].value = record?.[field] ?? "";
  }
  form.elements.ruleStatus.value = record?.ruleStatus ?? "";
  form.elements.summary.value = record?.summary ?? "";
  if (!record) form.elements.game.value = gameFilter.value;
  editor.showModal();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const values = Object.fromEntries(fields.map((field) => [field, form.elements[field].value.trim()]));
  const missing = fields.find((field) => field !== "notes" && !values[field]);
  if (missing) {
    showError("form-error", "请填写游戏、类型、简短标题和明细。");
    form.elements[missing].focus();
    return;
  }

  const id = editId ?? globalThis.crypto?.randomUUID?.() ??
    `variant-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const ruleStatus = form.elements.ruleStatus.value;
  const record = {
    id,
    ...values,
    ruleStatus: ruleStatuses.includes(ruleStatus) ? ruleStatus : "",
    summary: form.elements.summary.value.trim(),
  };
  if (!update((records) => {
    if (!editId) return [...records, record];
    if (!records.some((item) => item.id === id)) throw new Error("Variant was deleted");
    return records.map((item) => item.id === id ? record : item);
  }, "form-error")) return;

  editor.close();
  if (detail.open) detail.close();
  let selectedGame = gameFilter.value;
  if (!editId || (selectedGame && selectedGame !== record.game)) {
    search.value = "";
    selectedGame = record.game;
  }
  render(editId ? "已保存修改" : "已新增变体", selectedGame);
  const savedButton = [...results.querySelectorAll(".variant")].find((button) => button.dataset.id === id);
  (savedButton ?? search).focus();
});

get("cancel").onclick = () => editor.close();
get("add").onclick = () => openEditor();
resetFilters.onclick = () => {
  search.value = "";
  render("", "");
  search.focus();
};
search.addEventListener("input", () => render());
gameFilter.addEventListener("change", () => render());

try {
  variants = load();
  render();
  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey || event.newValue === null) return;
    try {
      variants = load();
      render();
    } catch {
      status.textContent = "无法读取其他标签页保存的变体。";
    }
  });
} catch {
  status.textContent = "无法读取或初始化变体。请检查浏览器的站点存储设置后刷新。";
  for (const control of [search, gameFilter, get("add"), resetFilters]) control.disabled = true;
}
