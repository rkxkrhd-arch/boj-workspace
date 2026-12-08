(() => {
  "use strict";

  globalThis.createBrowserRunner = function createBrowserRunner(container) {
    let connection;
    let sequence = 0;
    const pending = new Map();

    function connect() {
      if (connection) return connection;
      const url = new URL(chrome.runtime.getURL("browser-run/bridge.html"));
      const frame = document.createElement("iframe");
      frame.hidden = true;
      frame.title = "브라우저 코드 실행기";
      frame.src = url.href;
      const channel = new MessageChannel();
      const port = channel.port1;
      connection = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("브라우저 실행기를 열지 못했습니다.")), 8000);
        port.onmessage = ({data}) => {
          if (data?.type === "ready") {
            clearTimeout(timeout);
            resolve(port);
            return;
          }
          const request = pending.get(data?.id);
          if (!request) return;
          if (data.type === "phase") request.onPhase(data.phase);
          if (data.type === "result") {
            clearTimeout(request.timeout);
            pending.delete(data.id);
            request.resolve(data.result);
          }
        };
        frame.addEventListener("load", () => {
          frame.contentWindow.postMessage("boj-workspace-connect", `${url.protocol}//${url.host}`, [channel.port2]);
        }, {once: true});
        container.append(frame);
      }).catch(error => {
        port.close();
        frame.remove();
        connection = undefined;
        throw error;
      });
      return connection;
    }

    return {
      async warm(language) {
        try {
          (await connect()).postMessage({type: "warm", language});
        } catch {
          // The Run action retries the connection and reports any error.
        }
      },
      async run(language, code, input, onPhase) {
        const encoder = new TextEncoder();
        if (encoder.encode(code).length > 512 * 1024 || encoder.encode(input).length > 256 * 1024) {
          return {error: "코드는 512 KiB, 입력은 256 KiB까지 실행할 수 있습니다."};
        }
        try {
          const port = await connect();
          const id = ++sequence;
          return await new Promise(resolve => {
            const timeout = setTimeout(() => {
              pending.delete(id);
              resolve({error: "브라우저 실행기의 응답이 지연되었습니다. 다시 실행해 주세요."});
            }, 45000);
            pending.set(id, {resolve, timeout, onPhase});
            port.postMessage({type: "run", id, language, code, input});
          });
        } catch (error) {
          return {error: error.message};
        }
      }
    };
  };
})();
