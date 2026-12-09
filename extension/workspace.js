(() => {
  "use strict";

  const id = location.pathname.match(/^\/problem\/(\d+)\/?$/)?.[1];
  const statement = document.querySelector("#problem-body");
  const title = document.querySelector("#problem_title");
  if (!id || !statement || !title || document.getElementById("bojws")) return;
  const siteHeader = document.querySelector(".wrapper .header:has(.navbar), .header:has(.navbar)");
  const headerPosition = document.createComment("백준 메뉴 위치");
  const headerSlot = siteHeader?.getAttribute("slot");
  siteHeader?.before(headerPosition);

  const languages = {
    python: {
      filename: "main.py",
      starter: `def main():
    a, b = map(int, input().split())


if __name__ == "__main__":
    main()
`
    },
    java: {filename: "Main.java", starter: "import java.io.*;\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n        \n    }\n}\n"}
  };
  const preference = `bojws:${id}:language`;
  const draftKey = language => `bojws:${id}:${language}`;
  const starterKey = language => `bojws:starter:${language}`;
  const supportedLanguages = Object.keys(languages);
  const savedStarters = new Map();
  const starterFor = language => savedStarters.get(language) ?? languages[language].starter;
  const placeholder = document.createComment("백준 문제 본문 위치");
  statement.before(placeholder);

  const workspace = document.createElement("dialog");
  workspace.id = "bojws";
  workspace.setAttribute("aria-label", "백준 풀이 작업대");
  const host = document.createElement("div");
  host.className = "bw-host";
  workspace.append(host);
  const shadow = host.attachShadow({mode: "closed"});
  shadow.adoptedStyleSheets = [BojStyles];
  shadow.innerHTML = `
    <div class="bw-site-navigation"><slot name="site-navigation"></slot></div>
    <div class="bw-grid">
      <section class="bw-statement" aria-label="문제 지문">
        <div class="bw-problem-head">
          <h1 id="bojws-title" tabindex="-1"></h1>
          <dl class="bw-limits" hidden></dl>
        </div>
        <div class="bw-problem-body"><slot></slot></div>
      </section>
      <div class="bw-divider" role="separator" tabindex="0" aria-label="문제와 편집기 너비 조절" aria-orientation="vertical" aria-valuemin="28" aria-valuemax="65" aria-valuenow="39"></div>
      <section class="bw-coding" aria-label="코드와 실행 결과">
        <div class="bw-editor">
          <div class="bw-toolbar">
            <span class="bw-file"></span>
            <div class="bw-editor-actions">
              <label class="bw-language">언어
                <select aria-label="언어">
                  <option value="python">Python 3</option>
                  <option value="java">Java</option>
                </select>
              </label>
              <button class="bw-quiet" type="button" data-action="starter" aria-haspopup="dialog">기본 코드 변경</button>
              <button class="bw-quiet" type="button" data-action="reset" aria-haspopup="dialog">코드 초기화</button>
            </div>
          </div>
          <div class="bw-code"></div>
        </div>
        <section class="bw-tests" aria-labelledby="bojws-test-title">
          <div class="bw-toolbar">
            <h2 id="bojws-test-title">테스트</h2>
            <select class="bw-case-select" aria-label="테스트 입력 선택"></select>
          </div>
          <div class="bw-io">
            <div class="bw-input">
              <label for="bojws-stdin">표준 입력</label>
              <textarea id="bojws-stdin" rows="3" spellcheck="false"></textarea>
            </div>
            <div class="bw-result">
              <span id="bojws-output-label">실행 결과</span>
              <pre class="bw-output" tabindex="0" aria-labelledby="bojws-output-label"></pre>
              <p class="bw-run-status" role="status"></p>
            </div>
          </div>
        </section>
      </section>
    </div>
    <footer class="bw-footer">
      <span class="bw-save-status" role="status">문제별로 자동 저장</span>
      <div class="bw-actions">
        <button class="bw-quiet" type="button" data-action="close">원래 화면</button>
        <button class="bw-quiet" type="button" data-action="copy">코드 복사</button>
        <a class="bw-quiet bw-submit">제출 페이지</a>
        <button class="bw-primary" type="button" data-action="run" title="Ctrl+Enter">코드 실행 <kbd>Ctrl ↵</kbd></button>
      </div>
    </footer>
    <dialog class="bw-dialog bw-starter-dialog" aria-labelledby="bojws-starter-title">
      <form class="bw-starter-form">
        <h2 id="bojws-starter-title"></h2>
        <textarea aria-labelledby="bojws-starter-title" rows="9" spellcheck="false" autofocus></textarea>
        <label class="bw-starter-apply"><input type="checkbox"> 현재 풀이에도 적용</label>
        <p class="bw-starter-error" role="status" hidden></p>
        <div class="bw-actions">
          <button class="bw-quiet" type="button" data-action="cancel-starter">취소</button>
          <button class="bw-primary" type="submit">기본 코드 저장</button>
        </div>
      </form>
    </dialog>
    <dialog class="bw-dialog bw-reset-dialog" aria-labelledby="bojws-reset-title" aria-describedby="bojws-reset-message">
      <form method="dialog">
        <h2 id="bojws-reset-title">코드 초기화</h2>
        <p id="bojws-reset-message">현재 풀이의 코드를 이 언어의 기본 코드로 바꿀까요?</p>
        <div class="bw-actions">
          <button class="bw-quiet" type="submit" value="cancel" autofocus>취소</button>
          <button class="bw-primary" type="submit" value="reset">초기화</button>
        </div>
      </form>
    </dialog>`;
  (siteHeader?.closest(".wrapper") ?? document.body).append(workspace);
  const browserRunner = createBrowserRunner(shadow);

  const find = selector => shadow.querySelector(selector);
  const problemHeading = find("#bojws-title");
  const languageSelect = find(".bw-language select");
  const caseSelect = find(".bw-case-select");
  const stdin = find("#bojws-stdin");
  const output = find(".bw-output");
  const runStatus = find(".bw-run-status");
  const saveStatus = find(".bw-save-status");
  const runButton = find('[data-action="run"]');
  const resetButton = find('[data-action="reset"]');
  const resetDialog = find(".bw-reset-dialog");
  const starterDialog = find(".bw-starter-dialog");
  const starterForm = find(".bw-starter-form");
  const starterInput = starterForm.querySelector("textarea");
  const starterApply = starterForm.querySelector("input");
  const starterSave = starterForm.querySelector('[type="submit"]');
  const starterCancel = find('[data-action="cancel-starter"]');
  const starterError = find(".bw-starter-error");
  const submit = find(".bw-submit");
  const samples = new Map();
  const editors = new Map();
  const pendingDrafts = new Map();
  let saveTimer;
  let customInput = "";
  let running = false;

  problemHeading.textContent = title.textContent.trim();
  submit.href = `/submit/${id}`;
  const limits = find(".bw-limits");
  const cells = document.querySelectorAll("#problem-info tbody tr:first-child td");
  for (const [index, label] of ["시간", "메모리"].entries()) {
    if (!cells[index]) continue;
    const entry = document.createElement("div");
    const term = document.createElement("dt");
    const value = document.createElement("dd");
    term.textContent = label;
    value.textContent = cells[index].textContent.trim();
    entry.append(term, value);
    limits.append(entry);
  }
  limits.hidden = !limits.children.length;

  for (const example of statement.querySelectorAll('pre[id^="sample-input-"]')) {
    const number = example.id.match(/^sample-input-(\d+)$/)?.[1];
    if (!number) continue;
    const expected = statement.querySelector(`#sample-output-${number}`);
    samples.set(number, {input: example.textContent, expected: expected?.textContent});
    caseSelect.add(new Option(`예제 ${number}`, number));
  }
  caseSelect.add(new Option("직접 입력", "custom"));
  caseSelect.addEventListener("change", showInput);
  stdin.addEventListener("input", () => {customInput = stdin.value;});
  showInput();

  const openButton = document.createElement("button");
  openButton.id = "bojws-reopen";
  openButton.type = "button";
  openButton.className = "no-print";
  openButton.textContent = "풀이 작업대 열기";
  (title.closest(".page-header") || title.parentElement).after(openButton);
  openButton.addEventListener("click", showWorkspace);
  find('[data-action="close"]').addEventListener("click", () => workspace.close());

  workspace.addEventListener("close", () => {
    placeholder.after(statement);
    if (siteHeader) {
      if (headerSlot === null) siteHeader.removeAttribute("slot");
      else siteHeader.setAttribute("slot", headerSlot);
      headerPosition.after(siteHeader);
    }
    openButton.focus({preventScroll: true});
  });

  const scheme = matchMedia("(prefers-color-scheme: dark)");
  const observer = new MutationObserver(syncTheme);
  const appearanceAttributes = ["class", "style", "data-theme", "data-bs-theme", "data-color-mode", "data-color-scheme", "data-darkreader-mode"];
  for (const element of themeElements()) observer.observe(element, {attributes: true, attributeFilter: appearanceAttributes});
  observer.observe(document.head, {childList: true, subtree: true, attributes: true, attributeFilter: ["href", "media", "disabled"]});
  scheme.addEventListener("change", syncTheme);
  window.addEventListener("load", syncTheme, {once: true});
  document.head.addEventListener("load", syncTheme, true);

  function themeElements() {
    return [document.querySelector(".container.content"), document.querySelector(".wrapper"), document.body, document.documentElement].filter(Boolean);
  }

  function syncTheme() {
    const elements = themeElements();
    for (const element of [...elements].reverse()) {
      if (element.hasAttribute("data-darkreader-mode")) {
        workspace.dataset.theme = "dark";
        return;
      }
      const explicit = ["data-theme", "data-bs-theme", "data-color-mode", "data-color-scheme"]
        .map(name => element.getAttribute(name)?.trim().toLowerCase())
        .find(value => ["dark", "light", "auto", "system"].includes(value));
      const classTheme = ["dark", "light"].find(mode =>
        [mode, `theme-${mode}`, `${mode}-theme`, `${mode}-mode`, `${mode}mode`, `boj-${mode}`, `boj-${mode}-mode`]
          .some(name => element.classList.contains(name))
      );
      if (explicit || classTheme) {
        const selected = explicit || classTheme;
        workspace.dataset.theme = selected === "auto" || selected === "system" ? (scheme.matches ? "dark" : "light") : selected;
        return;
      }
    }

    for (const element of elements) {
      const style = getComputedStyle(element);
      const rgb = style.backgroundColor.match(/^rgba?\(([^)]+)\)$/)?.[1].split(/[, ]+/).map(Number);
      if (rgb && (rgb[3] ?? 1) > 0.5) {
        const [r, g, b] = rgb;
        workspace.dataset.theme = 0.2126 * r + 0.7152 * g + 0.0722 * b < 128 ? "dark" : "light";
        return;
      }
    }
    workspace.dataset.theme = scheme.matches ? "dark" : "light";
  }

  function showWorkspace() {
    if (workspace.open) return;
    syncTheme();
    if (siteHeader) {
      siteHeader.slot = "site-navigation";
      host.append(siteHeader);
    }
    host.append(statement);
    workspace.showModal();
    problemHeading.focus({preventScroll: true});
    editors.get(languageSelect.value)?.requestMeasure();
  }

  function showInput() {
    const sample = samples.get(caseSelect.value);
    stdin.value = sample?.input ?? customInput;
    stdin.readOnly = Boolean(sample);
    stdin.placeholder = sample ? "" : "실행할 입력을 여기에 적으세요.";
    if (!running) clearOutput();
  }

  function clearOutput() {
    output.textContent = "코드를 실행하면 여기에 표시됩니다.";
    output.dataset.empty = "true";
    setRunStatus("");
  }

  function setRunStatus(message, kind = "") {
    runStatus.textContent = message;
    runStatus.dataset.kind = kind;
  }

  async function saveDrafts() {
    clearTimeout(saveTimer);
    if (!pendingDrafts.size) return;
    const updates = Object.fromEntries(pendingDrafts);
    pendingDrafts.clear();
    try {
      await chrome.storage.local.set(updates);
      saveStatus.textContent = "브라우저에 저장됨";
    } catch {
      saveStatus.textContent = "저장 실패 · 코드를 복사해 두세요";
    }
  }

  function edit(language, text) {
    pendingDrafts.set(draftKey(language), text);
    saveStatus.textContent = "저장 중";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveDrafts, 160);
  }

  function updateSavedStarter(language, stored) {
    const code = typeof stored === "string" ? stored : stored?.code;
    const oldPythonDefault = language === "python" && stored === "a, b = map(int, input().split())\n";
    if (typeof code === "string" && !oldPythonDefault) {
      savedStarters.set(language, code);
    } else {
      savedStarters.delete(language);
    }
  }

  function replaceCode(language, code) {
    const editor = editors.get(language);
    if (editor.state.doc.toString() !== code) {
      editor.dispatch({
        changes: {from: 0, to: editor.state.doc.length, insert: code},
        userEvent: "input.replace"
      });
      if (!running) clearOutput();
    }
    editor.focus();
  }

  resetButton.addEventListener("click", () => {
    if (currentCode() === starterFor(languageSelect.value)) {
      saveStatus.textContent = "이미 기본 코드입니다";
      return;
    }
    resetDialog.showModal();
  });
  resetDialog.querySelector("form").addEventListener("submit", event => {
    if (event.submitter?.value !== "reset") return;
    event.preventDefault();
    const language = languageSelect.value;
    resetDialog.close();
    replaceCode(language, starterFor(language));
  });

  find('[data-action="starter"]').addEventListener("click", () => {
    const language = languageSelect.value;
    starterInput.value = starterFor(language);
    starterApply.checked = false;
    starterError.hidden = true;
    find("#bojws-starter-title").textContent = `${languages[language].filename} 기본 코드`;
    starterDialog.showModal();
  });
  starterCancel.addEventListener("click", () => starterDialog.close());
  starterDialog.addEventListener("cancel", event => {
    if (starterSave.disabled) event.preventDefault();
  });
  starterForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (starterSave.disabled) return;
    const language = languageSelect.value;
    const code = starterInput.value;
    const apply = starterApply.checked;
    starterSave.disabled = starterCancel.disabled = starterInput.disabled = starterApply.disabled = true;
    starterError.hidden = true;
    try {
      await chrome.storage.local.set({[starterKey(language)]: {code}});
    } catch {
      starterError.textContent = "기본 코드를 저장할 수 없습니다.";
      starterError.hidden = false;
      return;
    } finally {
      starterSave.disabled = starterCancel.disabled = starterInput.disabled = starterApply.disabled = false;
    }
    savedStarters.set(language, code);
    starterDialog.close();
    saveStatus.textContent = "기본 코드를 저장했습니다";
    if (apply) replaceCode(language, code);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const language of supportedLanguages) {
      const change = changes[starterKey(language)];
      if (change) updateSavedStarter(language, change.newValue);
    }
  });

  async function initialize() {
    let drafts = {};
    try {
      drafts = await chrome.storage.local.get([preference, ...supportedLanguages.map(draftKey), ...supportedLanguages.map(starterKey)]);
      for (const language of supportedLanguages) {
        updateSavedStarter(language, drafts[starterKey(language)]);
      }
    } catch {
      saveStatus.textContent = "브라우저 저장소를 열 수 없습니다";
    }
    if (Object.hasOwn(languages, drafts[preference])) languageSelect.value = drafts[preference];

    const parent = find(".bw-code");
    function showEditor() {
      const language = languageSelect.value;
      let editor = editors.get(language);
      if (!editor) {
        const text = drafts[draftKey(language)] ?? starterFor(language);
        editor = BojEditor(parent, language, text, value => edit(language, value));
        editors.set(language, editor);
      }
      for (const [key, view] of editors) view.dom.hidden = key !== language;
      find(".bw-file").textContent = languages[language].filename;
      editor.requestMeasure();
    }

    languageSelect.addEventListener("change", () => {
      showEditor();
      if (!running) clearOutput();
      browserRunner.warm(languageSelect.value);
      chrome.storage.local.set({[preference]: languageSelect.value}).catch(() => {
        saveStatus.textContent = "언어 설정을 저장할 수 없습니다";
      });
    });
    showEditor();
    showWorkspace();
    requestIdleCallback(() => browserRunner.warm(languageSelect.value), {timeout: 1000});
  }

  const currentCode = () => editors.get(languageSelect.value)?.state.doc.toString() ?? "";
  window.addEventListener("pagehide", saveDrafts);
  submit.addEventListener("click", saveDrafts);
  find('[data-action="copy"]').addEventListener("click", async event => {
    if (!event.isTrusted) return;
    try {
      await navigator.clipboard.writeText(currentCode());
      saveStatus.textContent = "코드를 복사했습니다";
    } catch {
      saveStatus.textContent = "코드 영역에서 Ctrl+A, Ctrl+C로 복사해 주세요";
    }
  });
  statement.addEventListener("click", async event => {
    const target = event.target.closest?.("button[data-clipboard-target]")?.dataset.clipboardTarget;
    if (!workspace.open || !event.isTrusted || !/^#sample-(input|output)-\d+$/.test(target ?? "")) return;
    const example = statement.querySelector(target);
    if (!example) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    try {
      await navigator.clipboard.writeText(example.textContent);
      saveStatus.textContent = "예제를 복사했습니다";
    } catch {
      saveStatus.textContent = "예제 영역을 선택해 복사해 주세요";
    }
  }, true);
  runButton.addEventListener("click", event => {
    if (event.isTrusted) run();
  });
  find(".bw-code").addEventListener("keydown", event => {
    if (event.isTrusted && event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      run();
    }
  });

  async function run() {
    if (running) return;
    const code = currentCode();
    if (!code.trim()) {
      setRunStatus("실행할 코드를 먼저 작성해 주세요.", "error");
      return;
    }
    const sample = samples.get(caseSelect.value);
    const language = languageSelect.value;
    running = true;
    for (const control of [runButton, resetButton, languageSelect, caseSelect, stdin]) control.disabled = true;
    output.textContent = "";
    output.dataset.empty = "false";
    setRunStatus("실행 중…");
    try {
      const result = await browserRunner.run(language, code, stdin.value, setRunStatus);
      if (!result || result.error) {
        setRunStatus(result?.error || "실행기 응답을 받지 못했습니다.", "error");
        return;
      }
      const {stdout, stderr, status, durationMs} = result;
      const displayed = [stdout, stderr].filter(Boolean).join(stdout.endsWith("\n") ? "" : "\n");
      output.textContent = displayed || "(출력 없음)";
      output.dataset.empty = String(!displayed);
      const elapsed = ` · ${durationMs} ms`;
      if (status !== "ok") {
        const statuses = {compile: "컴파일 오류", runtime: "실행 오류", timeout: "시간 초과", output: "출력 한도 초과"};
        setRunStatus((statuses[status] ?? "실행 실패") + elapsed, "error");
      } else if (sample?.expected !== undefined) {
        const normalized = value => value.replace(/\r\n/g, "\n").split("\n").map(line => line.trimEnd()).join("\n").trimEnd();
        const passed = normalized(stdout) === normalized(sample.expected);
        if (!passed) output.textContent += "\n\n기대 출력\n" + sample.expected;
        setRunStatus((passed ? "예제 출력 일치" : "예제 출력 불일치") + elapsed, passed ? "success" : "error");
      } else {
        setRunStatus("실행 완료" + elapsed, "success");
      }
    } catch {
      setRunStatus("확장 프로그램을 다시 로드한 뒤 페이지를 새로고침해 주세요.", "error");
    } finally {
      running = false;
      for (const control of [runButton, resetButton, languageSelect, caseSelect, stdin]) control.disabled = false;
    }
  }

  const divider = find(".bw-divider");
  const grid = find(".bw-grid");
  function resize(value) {
    const width = Math.min(65, Math.max(28, Math.round(value)));
    grid.style.setProperty("--statement-width", `${width}%`);
    divider.setAttribute("aria-valuenow", width);
  }
  function resizeFromPointer(event) {
    const bounds = grid.getBoundingClientRect();
    resize(100 * (event.clientX - bounds.left) / bounds.width);
  }
  divider.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    divider.setPointerCapture(event.pointerId);
    resizeFromPointer(event);
  });
  divider.addEventListener("pointermove", event => {
    if (divider.hasPointerCapture(event.pointerId)) resizeFromPointer(event);
  });
  divider.addEventListener("keydown", event => {
    const value = Number(divider.getAttribute("aria-valuenow"));
    const next = {ArrowLeft: value - 2, ArrowRight: value + 2, Home: 28, End: 65}[event.key];
    if (next === undefined) return;
    event.preventDefault();
    resize(next);
  });

  initialize().catch(error => console.error("백준 풀이 작업대를 열 수 없습니다.", error));
})();
