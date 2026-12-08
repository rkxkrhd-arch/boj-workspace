"use strict";

const allowedOrigins = new Set(["https://acmicpc.net", "https://www.acmicpc.net"]);
const assets = {
  python: ["worker-python.js", "python/pyodide.js", "python/pyodide.asm.js", "python/pyodide.asm.wasm",
    "python/python_stdlib.zip", "python/pyodide-lock.json"],
  java: ["worker-java.js", "java/adapter.java", "java/Scanner.java", "java/compiler.wasm", "java/compiler.wasm-runtime.js",
    "java/compile-classlib-teavm.bin", "java/runtime-classlib-teavm.bin"]
};
const loaded = new Map();

function loadAssets(language) {
  const current = loaded.get(language);
  if (current) return current;
  const promise = Promise.all(["worker-common.js", ...assets[language]].map(async path => {
    const response = await fetch(path);
    if (!response.ok) throw new Error("런타임 파일을 읽을 수 없습니다.");
    return [path.split("/").at(-1), await response.blob()];
  })).then(Object.fromEntries).catch(error => {
    loaded.delete(language);
    throw error;
  });
  loaded.set(language, promise);
  return promise;
}

function connectSandbox(port) {
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.src = "sandbox.html";
  const channel = new MessageChannel();
  const sandboxPort = channel.port1;
  sandboxPort.onmessage = ({data}) => port.postMessage(data);
  frame.addEventListener("load", () => {
    frame.contentWindow.postMessage("boj-sandbox-connect", "*", [channel.port2]);
  }, {once: true});
  document.body.append(frame);

  const sent = new Set();
  port.onmessage = async ({data}) => {
    if (!Object.hasOwn(assets, data?.language) || !["warm", "run"].includes(data.type)) return;
    try {
      if (data.type === "run" && !sent.has(data.language)) {
        port.postMessage({type: "phase", id: data.id, phase: "실행기 준비 중…"});
      }
      const resources = await loadAssets(data.language);
      if (!sent.has(data.language)) {
        sandboxPort.postMessage({type: "assets", language: data.language, resources});
        sent.add(data.language);
      }
      sandboxPort.postMessage(data);
    } catch {
      if (data.type === "run") {
        port.postMessage({type: "result", id: data.id, result: {error: "실행기 파일을 읽을 수 없습니다. 확장 프로그램을 다시 로드해 주세요."}});
      }
    }
  };
}

function acceptParent(event) {
  if (event.source !== parent || !allowedOrigins.has(event.origin)
      || event.data !== "boj-workspace-connect" || event.ports.length !== 1) return;
  removeEventListener("message", acceptParent);
  connectSandbox(event.ports[0]);
}
addEventListener("message", acceptParent);
