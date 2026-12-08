"use strict";

const assetsByLanguage = new Map();
const workers = new Map();
const encoder = new TextEncoder();
const phaseTimeouts = {compile: 18000, execute: 4500};

function startWorker(language) {
  const existing = workers.get(language);
  if (existing) return existing;
  const assets = assetsByLanguage.get(language);
  const workerCode = new Blob([assets["worker-common.js"], "\n", assets[`worker-${language}.js`]], {type: "text/javascript"});
  const url = URL.createObjectURL(workerCode);
  const worker = new Worker(url);
  const state = {worker, task: null};
  workers.set(language, state);

  function dispose() {
    worker.terminate();
    URL.revokeObjectURL(url);
    if (workers.get(language) === state) workers.delete(language);
  }

  state.ready = new Promise((resolve, reject) => {
    const startup = setTimeout(() => {
      dispose();
      reject(new Error("브라우저 실행기를 준비하는 데 시간이 너무 오래 걸립니다."));
    }, 19000);
    worker.onerror = event => {
      clearTimeout(startup);
      dispose();
      const error = new Error(event.message || "브라우저 실행기를 시작하지 못했습니다.");
      state.task?.reject(error);
      reject(error);
    };
    worker.onmessage = ({data}) => {
      if (data?.type === "ready") {
        clearTimeout(startup);
        resolve();
      } else if (data?.type === "boot-error") {
        clearTimeout(startup);
        dispose();
        reject(new Error(data.message));
      } else {
        state.task?.accept(data);
      }
    };
    worker.postMessage({type: "init", assets});
  });

  state.run = request => new Promise((resolve, reject) => {
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      state.task = null;
    };
    const setDeadline = phase => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        cleanup();
        dispose();
        resolve({stdout: "", stderr: "", status: "timeout"});
      }, phaseTimeouts[phase]);
    };
    state.task = {
      accept(data) {
        if (data?.type === "phase" && Object.hasOwn(phaseTimeouts, data.phase)) {
          setDeadline(data.phase);
          request.onPhase(data.phase === "compile" ? "컴파일 중…" : "실행 중…");
        }
        if (data?.type === "result") {
          cleanup();
          resolve(data.result);
        }
      },
      reject(error) {
        cleanup();
        reject(error);
      }
    };
    setDeadline(language === "java" ? "compile" : "execute");
    worker.postMessage({type: "run", code: request.code, input: request.input});
  });
  return state;
}

function acceptBridge(event) {
  if (event.source !== parent || event.data !== "boj-sandbox-connect" || event.ports.length !== 1) return;
  removeEventListener("message", acceptBridge);
  const port = event.ports[0];
  let running = false;
  port.onmessage = async ({data}) => {
    if (!["java", "python"].includes(data?.language)) return;
    if (data.type === "assets") {
      assetsByLanguage.set(data.language, data.resources);
      return;
    }
    if (data.type === "warm") {
      try { await startWorker(data.language).ready; } catch {}
      return;
    }
    if (data.type !== "run") return;
    const respond = result => port.postMessage({type: "result", id: data.id, result});
    if (running) {respond({error: "이미 실행 중입니다."}); return;}
    if (typeof data.code !== "string" || typeof data.input !== "string"
        || encoder.encode(data.code).length > 512 * 1024 || encoder.encode(data.input).length > 256 * 1024) {
      respond({error: "실행할 코드와 입력 크기를 확인해 주세요."});
      return;
    }
    running = true;
    const started = performance.now();
    const onPhase = phase => port.postMessage({type: "phase", id: data.id, phase});
    try {
      onPhase("실행기 준비 중…");
      const state = startWorker(data.language);
      await state.ready;
      const result = await state.run({code: data.code, input: data.input, onPhase});
      respond({...result, durationMs: Math.round(performance.now() - started)});
    } catch (error) {
      respond({error: error.message});
    } finally {
      running = false;
    }
  };
  port.postMessage({type: "ready"});
}
addEventListener("message", acceptBridge);
