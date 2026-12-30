// Render the real theme provider, saved edits and buttons without a device or sync requests.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const native = require("react-native-web");

function load(file, modules) {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, name => modules[name] ?? {});
  return exports;
}

for (const system of ["light", "dark"]) {
  test("saved edits follow the " + system + " system appearance and simplify a blocked pin", () => {
    const modules = {
      react: React,
      "react/jsx-runtime": require("react/jsx-runtime"),
      "react-native": { ...native, useColorScheme: () => system, Modal: ({ children }) => children },
      "react-native-safe-area-context": { SafeAreaView: native.View },
      "expo-router": { useRouter: () => ({}) },
      "@/components/ui/app-icon": { AppIcon: () => null },
      "@/context/todays-route-context": { useTodayRoute: () => ({ userId: "test" }) },
      "@/utils/stop-sync-queue": { stopChangeChain: itemList => itemList.map(item => item.id) },
    };
    const theme = load("constants/theme.ts", modules);
    modules["@/constants/theme"] = theme;
    const provider = load("context/theme-context.tsx", modules);
    modules["@/context/theme-context"] = provider;
    modules["@/components/ui/app-button"] = load("components/ui/app-button.tsx", modules);
    const pin = {
      id: "pin", stopId: "example", name: "Example", kind: "zone", state: "review",
      payload: { lat: 39.123, lng: -108.456 }, expected: { entrance_lat: null, entrance_lng: null },
    };
    // Seed only the screen hooks. No stored appearance override, so the provider uses System.
    modules.react = { ...React, useState(initial) {
      if (initial instanceof Set) return React.useState(new Set([pin.stopId]));
      if (Array.isArray(initial)) return React.useState([pin]);
      return React.useState(initial === false ? true : initial);
    }};
    const { StopSyncStatus } = load("components/stop-sync-status.tsx", modules);
    const html = renderToStaticMarkup(React.createElement(provider.AppThemeProvider, null,
      React.createElement(StopSyncStatus)));
    const colors = theme.Colors[system];
    for (const color of [colors.background, colors.surface, colors.textPrimary, colors.dangerText]) {
      const rgb = color.slice(1).match(/../g).map(hex => parseInt(hex, 16)).join(",");
      assert.ok(html.includes("rgba(" + rgb + ","), "Missing " + color);
    }
    assert.match(html, /Sync paused/);
    assert.match(html, /Add pin/);
    assert.match(html, /Retry Sync/);
    assert.match(html, /Discard This Edit/);
    assert.doesNotMatch(html, /39\.123|108\.456|No server comparison|Keep FreightIQ Version|Before this edit/);
  });
}
