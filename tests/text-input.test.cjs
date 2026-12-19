const assert = require("node:assert/strict");
const { readFileSync, readdirSync } = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

const file = "components/ui/text-input.tsx";
const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
});

// Inspect the props sent to the keyboard across edits and app-driven changes.
// The real dictation session still requires a physical device.
function field(OS, props = {}) {
  const exports = {};
  const ref = {};
  let state, effect;
  const react = {
    forwardRef: fn => props => fn(props, props.ref),
    useState(initial) {
      state ??= initial;
      return [state, next => { state = typeof next === "function" ? next(state) : next; }];
    },
    useLayoutEffect(fn) { effect = fn; },
  };
  const modules = {
    react,
    "react/jsx-runtime": { jsx: (type, props) => type(props) },
    "react-native": { Platform: { OS }, TextInput: props => props },
  };
  vm.runInNewContext(outputText, { exports, require: name => modules[name] });
  return value => {
    const result = exports.TextInput({ ref, value, onChangeText() {}, ...props });
    effect?.();
    assert.equal(result.ref, ref);
    return result;
  };
}

test("live search, multiline dictation, typed edits and repeated digits stay native", () => {
  for (const multiline of [true, false]) {
    const changes = [];
    const render = field("ios", { multiline, onChangeText: text => changes.push(text) });
    let input = render("");
    const edits = ["Colorado custom", "Colorado custom fire pits", "Colorado custom fire pits",
      "", "5555 Main St", "555 Main St", "Walla Walla", "Walla Walla\nGate 22"];
    for (const text of edits) {
      input.onChangeText(text);
      input = render(text);
      assert.equal(input.value, undefined);
      assert.equal(input.defaultValue, "");
      assert.equal(input.multiline, multiline);
    }
    assert.deepEqual(changes, edits);
  }
});

test("prefill, clear, collection restore and formatting write only the app replacement", () => {
  const render = field("ios");
  let input = render("Telluride");
  assert.equal(input.defaultValue, "Telluride");
  for (const [typed, replacement] of [["Telluride Co", ""], ["", "Telluride"], ["9701", "(970) 1"]]) {
    input.onChangeText(typed);
    assert.equal(render(replacement).value, replacement);
    input = render(replacement);
    assert.equal(input.value, undefined);
    assert.equal(input.defaultValue, replacement);
  }
});

test("Android, password visibility and verification codes retain original behavior", () => {
  for (const props of [{ secureTextEntry: true }, { textContentType: "password", secureTextEntry: false },
    { textContentType: "newPassword" }, { textContentType: "oneTimeCode" }]) {
    assert.equal(field("ios", props)("1234").value, "1234");
  }
  const render = field("android");
  for (const value of ["Fire Pits", "Ridgway", ""]) assert.equal(render(value).value, value);
});

test("mobile screens use the shared input, including new screens", () => {
  for (const dir of ["app", "components", "modules"]) {
    for (const name of readdirSync(dir, { recursive: true })) {
      const path = dir + "/" + name;
      if (path === file || !/\.[jt]sx?$/.test(name)) continue;
      const code = readFileSync(path, "utf8");
      if (!code.includes("TextInput")) continue;
      const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest);
      for (const stmt of source.statements) {
        if (!ts.isImportDeclaration(stmt) || stmt.moduleSpecifier.text !== "react-native" ||
            stmt.importClause?.isTypeOnly) continue;
        for (const item of stmt.importClause?.namedBindings?.elements ?? []) {
          if (!item.isTypeOnly) assert.notEqual((item.propertyName ?? item.name).text, "TextInput", path);
        }
      }
    }
  }
});
