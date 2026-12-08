let loadTeaVM;
let compilerExports;
let sdk;
let classLibrary;
let entrySource;
let scannerSource;
let previous;

async function prepareJava(assets) {
  const loader = URL.createObjectURL(new Blob([assets["compiler.wasm-runtime.js"]], {type: "text/javascript"}));
  try {
    importScripts(loader);
    loadTeaVM = globalThis.bojTeaVMLoad;
  } finally {
    URL.revokeObjectURL(loader);
  }
  let binary;
  [binary, sdk, classLibrary, entrySource, scannerSource] = await Promise.all([
    assets["compiler.wasm"].arrayBuffer(),
    assets["compile-classlib-teavm.bin"].arrayBuffer().then(buffer => new Int8Array(buffer)),
    assets["runtime-classlib-teavm.bin"].arrayBuffer().then(buffer => new Int8Array(buffer)),
    assets["adapter.java"].text(),
    assets["Scanner.java"].text()
  ]);
  ({exports: compilerExports} = await loadTeaVM(binary, {noAutoImports: true}));
}

// Leave comments and literals unchanged, including examples that contain "System.in".
function adaptJava(source) {
  const parts = new RegExp([
    '"""(?:\\\\[\\s\\S]|(?!""")[\\s\\S])*"""',
    '"(?:\\\\[\\s\\S]|[^"\\\\])*"',
    "'(?:\\\\[\\s\\S]|[^'\\\\])*'",
    "//[^\\r\\n]*",
    "/\\*[\\s\\S]*?\\*/",
    "import\\s+java\\s*\\.\\s*util\\s*\\.\\s*Scanner\\s*;",
    "\\bjava\\s*\\.\\s*util\\s*\\.\\s*Scanner\\b",
    "\\b(?:java\\s*\\.\\s*lang\\s*\\.\\s*)?System\\s*\\.\\s*in\\b",
    "\\bScanner\\b"
  ].join("|"), "g");
  let needsScanner = false;
  let customScanner = false;
  const preserveLines = value => value.replace(/[^\r\n]/g, "");
  const adjusted = source.replace(parts, (part, offset) => {
    if (/^[/"']/.test(part)) return part;
    if (part.startsWith("import")) {
      needsScanner = true;
      return part.replace(/[^\r\n]/g, " ");
    }
    if (part.endsWith("Scanner")) {
      needsScanner = true;
      if (part === "Scanner" && /\b(?:class|interface|record|enum)\s+$/.test(source.slice(0, offset))) {
        customScanner = true;
      }
      return "Scanner" + preserveLines(part);
    }
    return "BojBrowserEntry.input" + preserveLines(part);
  });
  return {source: adjusted, needsScanner: needsScanner && !customScanner};
}

async function compileJava(code, report) {
  if (previous?.code === code) return previous.binary;
  self.postMessage({type: "phase", phase: "compile"});
  const compiler = compilerExports.createCompiler();
  compiler.setSdk(sdk);
  compiler.setTeaVMClasslib(classLibrary);
  const errors = [];
  const listener = compiler.onDiagnostic(diagnostic => {
    if (diagnostic.severity === "error") {
      const prefix = diagnostic.lineNumber > 0 ? `${diagnostic.fileName ?? "Main.java"}:${diagnostic.lineNumber}: ` : "";
      errors.push(prefix + diagnostic.message);
    }
  });
  try {
    const adjusted = adaptJava(code);
    compiler.addSourceFile("Main.java", adjusted.source);
    compiler.addSourceFile("BojBrowserEntry.java", entrySource);
    if (adjusted.needsScanner) compiler.addSourceFile("Scanner.java", scannerSource);
    const compiled = compiler.compile() && await compiler.generateWebAssembly({
      outputName: "program", mainClass: "BojBrowserEntry", strictMode: true,
      obfuscated: true, asyncEnabled: false
    });
    if (!compiled) {
      report(errors.join("\n") || "Main 클래스와 main 메서드를 확인해 주세요.");
      return null;
    }
    const binary = compiler.getWebAssemblyOutputFile("program.wasm");
    previous = {code, binary};
    return binary;
  } finally {
    listener.destroy();
  }
}

self.onmessage = async ({data}) => {
  if (data.type === "init") {
    try {
      await prepareJava(data.assets);
      self.postMessage({type: "ready"});
    } catch (error) {
      self.postMessage({type: "boot-error", message: `Java 컴파일러를 시작할 수 없습니다. ${error.message}`});
    }
    return;
  }
  if (data.type !== "run") return;
  const output = captureOutput();
  let status = "compile";
  try {
    const binary = await compileJava(data.code, output.stderr);
    if (binary) {
      status = "runtime";
      self.postMessage({type: "phase", phase: "execute"});
      const app = await loadTeaVM(binary, {
        noAutoImports: true,
        installImports(imports) {
          imports.teavmConsole.putcharStdout = character => output.stdout(String.fromCharCode(character));
          imports.teavmConsole.putcharStderr = character => output.stderr(String.fromCharCode(character));
        }
      });
      await app.exports.main([data.input]);
      status = "ok";
    }
  } catch (error) {
    if (error?.exitCode === 0) status = "ok";
    else {
      try { output.stderr(String(error?.message || error)); } catch {}
    }
  }
  self.postMessage({type: "result", result: output.finish(status)});
};
