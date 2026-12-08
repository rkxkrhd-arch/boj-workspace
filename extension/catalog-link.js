(() => {
  "use strict";

  const navigation = document.querySelector(".header .navbar .navbar-nav");
  if (!navigation || document.querySelector("#bojws-catalog-link")) return;

  const route = "#boj-workspace";
  const stateKeys = ["topic", "level", "q", "sort", "page"];
  const catalog = new URL(chrome.runtime.getURL("catalog.html"));
  const catalogOrigin = `${catalog.protocol}//${catalog.host}`;
  const home = new URL("/problemset", location.origin);
  home.hash = route;
  let mounted;

  const item = document.createElement("li");
  const link = document.createElement("a");
  link.id = "bojws-catalog-link";
  link.textContent = "난이도별 문제";
  link.href = home.href;

  item.append(link);
  const problemMenu = navigation.querySelector('a[href="/problemset"]')?.closest("li.dropdown");
  if (problemMenu?.parentElement === navigation) problemMenu.after(item);
  else navigation.append(item);

  function syncTheme() {
    if (!mounted) return;
    const theme = currentTheme();
    if (mounted.theme === theme) return;
    mounted.theme = theme;
    mounted.frame.contentWindow?.postMessage({type: "bojws:theme", theme}, catalogOrigin);
  }

  function syncRoute() {
    const isCatalog = /^\/problemset\/?$/.test(location.pathname)
      && (location.hash === route || location.hash.startsWith(route + "?"));
    if (mounted && (!isCatalog || mounted.hash !== location.hash)) unmount();
    if (!isCatalog || mounted) return;

    const container = document.querySelector(".wrapper .container.content, main.container.content, .container.content");
    if (!container) return;
    const params = new URLSearchParams(location.hash.slice(route.length + 1));
    const url = new URL(catalog);
    url.searchParams.set("site", location.origin);
    const theme = currentTheme();
    url.searchParams.set("theme", theme);
    for (const key of stateKeys) {
      const value = params.get(key);
      if (value) url.searchParams.set(key, value.slice(0, 120));
    }
    const frame = document.createElement("iframe");
    frame.id = "bojws-catalog-frame";
    frame.title = "난이도별 문제";
    frame.hidden = true;
    frame.style.cssText = "width:100%;min-height:240px;border:0";
    frame.src = url.href;

    const observer = new MutationObserver(syncTheme);
    const attributes = {attributes: true, attributeFilter: ["class", "style", "data-theme",
      "data-bs-theme", "data-color-mode", "data-color-scheme", "data-darkreader-mode"]};
    observer.observe(document.documentElement, attributes);
    observer.observe(document.body, attributes);
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", syncTheme);
    mounted = {
      frame, observer, scheme, container, theme, hash: location.hash, previousTitle: document.title,
      original: [], previousActive: problemMenu?.classList.contains("active")
    };
    document.title = "난이도별 문제 - Baekjoon Online Judge";
    item.classList.add("active");
    problemMenu?.classList.remove("active");
    link.setAttribute("aria-current", "page");
    link.href = location.href;
    container.append(frame);
  }

  function unmount() {
    const {frame, observer, scheme, previousTitle, previousActive, original} = mounted;
    mounted = undefined;
    observer.disconnect();
    scheme.removeEventListener("change", syncTheme);
    frame.remove();
    for (const [element, display, priority] of original) {
      if (display) element.style.setProperty("display", display, priority);
      else element.style.removeProperty("display");
    }
    document.title = previousTitle;
    item.classList.remove("active");
    if (previousActive) problemMenu?.classList.add("active");
    link.removeAttribute("aria-current");
    link.href = home.href;
  }

  window.addEventListener("message", event => {
    if (!mounted || event.origin !== catalogOrigin || event.source !== mounted.frame.contentWindow) return;
    const data = event.data;
    if (data?.type === "bojws:ready" && mounted.frame.hidden) {
      mounted.original = [...mounted.container.children].filter(element => element !== mounted.frame).map(element => {
        const info = [element, element.style.getPropertyValue("display"), element.style.getPropertyPriority("display")];
        element.style.setProperty("display", "none", "important");
        return info;
      });
      mounted.frame.hidden = false;
      mounted.frame.style.display = "block";
      mounted.frame.contentWindow.postMessage({type: "bojws:theme", theme: mounted.theme}, catalogOrigin);
    } else if (data?.type === "bojws:height" && Number.isFinite(data.height)) {
      mounted.frame.style.height = `${Math.min(14000, Math.max(240, Math.ceil(data.height)))}px`;
    } else if (data?.type === "bojws:state" && data.values && typeof data.values === "object") {
      const params = new URLSearchParams();
      for (const key of stateKeys) {
        const value = data.values[key];
        if (typeof value === "string" && value) params.set(key, value.slice(0, 120));
      }
      const next = new URL(location.href);
      next.hash = route + (params.size ? `?${params}` : "");
      if (next.href !== location.href) history.replaceState(history.state, "", next.href);
      mounted.hash = next.hash;
      link.href = next.href;
    }
  });
  window.addEventListener("hashchange", syncRoute);
  syncRoute();

  function currentTheme() {
    const surfaces = [document.querySelector(".container.content"), document.querySelector(".wrapper"), document.body, document.documentElement].filter(Boolean);
    const systemDark = matchMedia("(prefers-color-scheme: dark)").matches;
    for (const element of [...surfaces].reverse()) {
      if (element.hasAttribute("data-darkreader-mode")) return "dark";
      for (const key of ["theme", "bsTheme", "colorMode", "colorScheme"]) {
        const setting = element.dataset[key]?.trim().toLowerCase();
        if (setting === "dark" || setting === "light") return setting;
        if (setting === "auto" || setting === "system") return systemDark ? "dark" : "light";
      }
      const theme = ["dark", "light"].find(mode => [mode, `theme-${mode}`, `${mode}-theme`, `${mode}-mode`, `${mode}mode`, `boj-${mode}`, `boj-${mode}-mode`].some(name => element.classList.contains(name)));
      if (theme) return theme;
    }
    for (const element of surfaces) {
      const values = getComputedStyle(element).backgroundColor.match(/^rgba?\(([^)]+)\)$/)?.[1].split(/[, ]+/).map(Number);
      if (!values) continue;
      const [r, g, b, alpha = 1] = values;
      if (alpha > 0.5) return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128 ? "dark" : "light";
    }
    return systemDark ? "dark" : "light";
  }
})();
