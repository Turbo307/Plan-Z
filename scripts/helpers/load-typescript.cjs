const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

module.exports = function typescriptLoader(mocks = {}) {
  const cache = new Map();
  function load(filename) {
    filename = path.resolve(__dirname, "../..", filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    const customRequire = name => {
      if (Object.prototype.hasOwnProperty.call(mocks, name)) return mocks[name];
      if (name.startsWith("@/") || name.startsWith(".")) {
        const target = name.startsWith("@/") ? path.resolve(__dirname, "../../src", name.slice(2)) : path.resolve(path.dirname(filename), name);
        return load(fs.existsSync(target + ".ts") ? target + ".ts" : target + ".tsx");
      }
      return require(name);
    };
    vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename })(customRequire, module, module.exports);
    return module.exports;
  }
  return load;
};
