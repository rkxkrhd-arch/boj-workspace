let python;

async function preparePython(assets) {
  const indexURL = "https://boj-runtime.invalid/";
  const originalImportScripts = self.importScripts.bind(self);
  const scriptUrls = new Map(["pyodide.js", "pyodide.asm.js"].map(name => {
    const blob = new Blob([assets[name]], {type: "application/javascript"});
    return [name, URL.createObjectURL(blob)];
  }));
  self.importScripts = (...urls) => originalImportScripts(...urls.map(url => {
    const name = String(url).replace(indexURL, "");
    if (!scriptUrls.has(name)) throw new Error("지원하는 Python 런타임 파일이 아닙니다.");
    return scriptUrls.get(name);
  }));
  self.fetch = async request => {
    const url = typeof request === "string" ? request : request.url ?? request.href;
    const name = url?.startsWith(indexURL) ? url.slice(indexURL.length) : null;
    if (name && Object.hasOwn(assets, name) && !scriptUrls.has(name)) {
      const type = name.endsWith(".wasm") ? "application/wasm" : "application/octet-stream";
      return new Response(assets[name], {headers: {"Content-Type": type}});
    }
    throw new Error("브라우저 실행 환경에서 이 파일은 사용할 수 없습니다.");
  };
  self.importScripts(`${indexURL}pyodide.js`);
  const lockFileContents = JSON.parse(await assets["pyodide-lock.json"].text());
  python = await loadPyodide({indexURL, lockFileContents, fullStdLib: false});
}

const runPythonProgram = `
import builtins, io, sys, traceback, types

def execute(code, write_out, write_error):
    class Stream(io.TextIOBase):
        @property
        def encoding(self):
            return "utf-8"
        def __init__(self, sink):
            self.sink = sink
        def writable(self):
            return True
        def write(self, text):
            self.sink(text)
            return len(text)

    old_stdin, old_stdout, old_stderr = sys.stdin, sys.stdout, sys.stderr
    old_main = sys.modules["__main__"]
    old_limit = sys.getrecursionlimit()
    old_argv = sys.argv
    module = types.ModuleType("__main__")
    module.__file__ = "main.py"
    try:
        sys.stdin = io.TextIOWrapper(io.BufferedReader(io.FileIO(0, "r", closefd=False)), encoding="utf-8")
        sys.stdout, sys.stderr = Stream(write_out), Stream(write_error)
        sys.modules["__main__"] = module
        sys.argv = ["main.py"]
        try:
            compiled = builtins.compile(code, "main.py", "exec")
        except SyntaxError:
            traceback.print_exc(limit=0)
            return "compile"
        try:
            exec(compiled, module.__dict__)
            return "ok"
        except SystemExit as error:
            if error.code in (None, 0):
                return "ok"
            print(error, file=sys.stderr)
            return "runtime"
        except BaseException as error:
            traceback.print_exception(type(error), error, error.__traceback__.tb_next)
            return "runtime"
    finally:
        sys.stdin, sys.stdout, sys.stderr = old_stdin, old_stdout, old_stderr
        sys.modules["__main__"] = old_main
        sys.argv = old_argv
        sys.setrecursionlimit(old_limit)
`;

let executePython;
self.onmessage = async ({data}) => {
  if (data.type === "init") {
    try {
      await preparePython(data.assets);
      const globals = python.toPy({});
      python.runPython(runPythonProgram, {globals});
      executePython = globals.get("execute");
      globals.destroy();
      self.postMessage({type: "ready"});
    } catch (error) {
      self.postMessage({type: "boot-error", message: `Python 실행기를 시작할 수 없습니다. ${error.message}`});
    }
    return;
  }
  if (data.type !== "run") return;
  const output = captureOutput();
  const input = new TextEncoder().encode(data.input);
  let cursor = 0;
  python.setStdin({
    isatty: false,
    read(buffer) {
      const block = input.subarray(cursor, cursor + buffer.length);
      buffer.set(block);
      cursor += block.length;
      return block.length;
    }
  });
  let status = "runtime";
  self.postMessage({type: "phase", phase: "execute"});
  try {
    status = executePython(data.code, output.stdout, output.stderr);
  } catch (error) {
    try { output.stderr(String(error)); } catch {}
  }
  self.postMessage({type: "result", result: output.finish(status)});
};
