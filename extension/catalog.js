"use strict";

const levels = [
  {id: "first", name: "왕초급"},
  {id: "basic", name: "초급"},
  {id: "mid", name: "중급"},
  {id: "advanced", name: "고급"}
];
const collator = new Intl.Collator("ko", {numeric: true});
const pageSize = 20;
const params = new URLSearchParams(location.search);
const siteParam = params.get("site");
const embeddedSite = window.parent !== window && ["https://acmicpc.net", "https://www.acmicpc.net"].includes(siteParam)
  ? siteParam : "";
const bojOrigin = embeddedSite || "https://acmicpc.net";
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
let savedTheme = params.get("theme");
function applyTheme() {
  document.documentElement.dataset.theme = ["light", "dark"].includes(savedTheme)
    ? savedTheme : (systemTheme.matches ? "dark" : "light");
}
applyTheme();
systemTheme.addEventListener("change", applyTheme);

if (embeddedSite) {
  document.documentElement.dataset.embedded = "true";
  for (const link of document.querySelectorAll('a[href^="https://acmicpc.net/"]')) {
    link.target = "_top";
  }
  window.addEventListener("message", event => {
    if (event.source !== parent || event.origin !== embeddedSite || event.data?.type !== "bojws:theme") return;
    if (!["dark", "light"].includes(event.data.theme)) return;
    savedTheme = event.data.theme;
    applyTheme();
  });
  const main = document.querySelector("main");
  new ResizeObserver(() => {
    parent.postMessage({type: "bojws:height", height: main.getBoundingClientRect().height}, embeddedSite);
  }).observe(main);
  parent.postMessage({type: "bojws:ready"}, embeddedSite);
}

const byId = id => document.getElementById(id);
const levelPicker = byId("levels");
const topicPicker = byId("topic");
const topicMore = byId("topic-more");
const search = byId("search");
const sort = byId("sort");
const list = byId("list");
const count = byId("count");
const heading = byId("result-heading");
const empty = byId("empty");
const pages = byId("pages");
const previous = byId("prev");
const next = byId("next");
const reset = byId("reset");

const requestedPage = Number(params.get("page"));
let currentPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
let currentLevel = levels.find(level => level.id === params.get("level")) ?? levels[0];
let problems = [];
const topics = new Map();

function textElement(tag, value, className) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

function setupLevelButtons() {
  for (const level of levels) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "level";
    button.dataset.level = level.id;
    button.append(
      textElement("strong", level.name),
      textElement("span", "", "level-count")
    );
    button.addEventListener("click", () => {
      if (currentLevel === level) return;
      currentLevel = level;
      currentPage = 1;
      render();
    });
    levelPicker.append(button);
  }
}

function showTopic() {
  const group = topics.get(topicPicker.value);
  const size = group.problems.length;
  const bucketCount = Math.min(levels.length, size);
  problems = group.problems.map(([number, title], index) => ({
    number, title, level: levels[Math.floor(index * bucketCount / size)].id
  }));
  topicMore.href = group.tagId
    ? `${bojOrigin}/problem/tag/${group.tagId}` : `${bojOrigin}/problem/tags`;
  topicMore.textContent = group.tagId
    ? "백준에서 이 유형의 문제 더 보기 ↗" : "백준 알고리즘 분류 보기 ↗";
  const counts = new Map();
  for (const {level} of problems) counts.set(level, (counts.get(level) ?? 0) + 1);
  for (const button of levelPicker.children) {
    button.querySelector(".level-count").textContent = `${counts.get(button.dataset.level) ?? 0}문제`;
  }
}

function saveLocation() {
  const values = {
    level: currentLevel.id,
    topic: topicPicker.value,
    q: search.value.trim(),
    sort: sort.value === "study" ? "" : sort.value,
    page: currentPage > 1 ? String(currentPage) : ""
  };
  if (embeddedSite) {
    parent.postMessage({type: "bojws:state", values}, embeddedSite);
    return;
  }
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(values)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== location.href) history.replaceState(null, "", url.href);
}

function normalize(text) {
  return text.normalize("NFC").toLowerCase().replace(/\s+/g, "");
}

function render() {
  for (const button of levelPicker.children) button.setAttribute("aria-pressed", button.dataset.level === currentLevel.id);
  const query = normalize(search.value).replace(/^#(?=\d)/, "");
  const filtered = problems.filter(problem => {
    if (problem.level !== currentLevel.id) return false;
    return !query || normalize(problem.title).includes(query) || String(problem.number).includes(query);
  });
  if (sort.value === "id") filtered.sort((a, b) => a.number - b.number);
  if (sort.value === "title") filtered.sort((a, b) => collator.compare(a.title, b.title) || a.number - b.number);

  const pageTotal = Math.max(1, Math.ceil(filtered.length / pageSize));
  currentPage = Math.min(currentPage, pageTotal);
  const start = (currentPage - 1) * pageSize;
  const end = Math.min(start + pageSize, filtered.length);
  heading.textContent = `${topicPicker.value} · ${currentLevel.name}`;
  count.textContent = filtered.length ? `${filtered.length}문제 · ${start + 1}–${end}` : "0문제";
  list.hidden = !filtered.length;
  empty.hidden = Boolean(filtered.length);
  byId("empty-text").textContent = query
    ? "검색어와 일치하는 문제가 없습니다." : "이 난이도에 담긴 문제가 없습니다.";
  reset.hidden = !query;
  pages.hidden = pageTotal < 2;
  previous.disabled = currentPage === 1;
  next.disabled = currentPage === pageTotal;
  byId("page-label").textContent = `${currentPage} / ${pageTotal}`;

  const rows = document.createDocumentFragment();
  for (const problem of filtered.slice(start, end)) {
    const row = document.createElement("tr");
    const titleCell = document.createElement("td");
    const link = textElement("a", problem.title);
    link.href = `${bojOrigin}/problem/${problem.number}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    titleCell.append(link);
    row.append(textElement("td", problem.number), titleCell);
    rows.append(row);
  }
  byId("problems").replaceChildren(rows);
  saveLocation();
}

function resetPage() {
  currentPage = 1;
  render();
}

function changePage(offset) {
  currentPage += offset;
  render();
  heading.focus({preventScroll: true});
  heading.scrollIntoView({block: "start"});
}

async function initialize() {
  const response = await fetch("catalog-data.json");
  if (!response.ok) throw new Error("catalog missing");
  const data = await response.json();
  for (const group of data.groups) topics.set(group.name, group);
  if (!topics.size) throw new Error("catalog empty");

  setupLevelButtons();
  const topicNames = [...topics.keys()].sort(collator.compare);
  for (const name of topicNames) topicPicker.add(new Option(`${name} (${topics.get(name).problems.length})`, name));
  const initialTopic = params.get("topic");
  topicPicker.value = topics.has(initialTopic) ? initialTopic : "입출력·사칙연산";
  showTopic();
  search.value = (params.get("q") ?? "").slice(0, 120);
  sort.value = ["id", "title"].includes(params.get("sort")) ? params.get("sort") : "study";
  for (const control of [topicPicker, search, sort]) control.disabled = false;
  topicPicker.addEventListener("change", () => {
    showTopic();
    resetPage();
  });
  sort.addEventListener("change", resetPage);
  search.addEventListener("input", event => {if (!event.isComposing) resetPage();});
  search.addEventListener("compositionend", resetPage);
  previous.addEventListener("click", () => changePage(-1));
  next.addEventListener("click", () => changePage(1));
  reset.addEventListener("click", () => {
    search.value = "";
    resetPage();
    search.focus();
  });
  render();
}

initialize().catch(error => {
  console.error("난이도별 문제를 불러오지 못했습니다.", error);
  count.textContent = "문제 목록을 불러오지 못했습니다.";
  byId("empty-text").textContent = "확장 프로그램을 다시 로드하고 이 탭을 새로고침해 주세요.";
  reset.hidden = true;
  empty.hidden = false;
});
