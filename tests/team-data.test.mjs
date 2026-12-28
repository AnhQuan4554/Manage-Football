import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
function load(file, dependencies = {}) {
  const source = readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  const module = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (name) => {
      if (name in dependencies) return dependencies[name];
      assert.ok(!name.startsWith("@/"), "Unexpected dependency: " + name);
      return require(name);
    },
    module,
    module.exports,
  );
  return module.exports;
}

const response = load("lib/response.ts");
function teamService(result, selectedTeamId) {
  return load("features/team-profile/services/teamApiService.ts", {
    "next/headers": {
      cookies: async () => ({ get: () => ({ value: selectedTeamId }) }),
    },
    "@/lib/response": response,
    "@/lib/supabase/timeout": { withSupabaseTimeout: async (query) => query },
    "@/lib/supabase/server": {
      createClient: async () => ({
        from: (table) => ({
          select: () => {
            if (table === "teams") return { order: async () => result };
            assert.equal(table, "team_members");
            return { eq: async () => ({ data: [], error: null }) };
          },
        }),
      }),
    },
  });
}

test("an empty database never produces a sample current team", async () => {
  const service = teamService({ data: [], error: null }, "team-pinkstorm");
  assert.deepEqual((await service.listTeams()).data, []);
  const current = await service.getCurrentTeam();
  assert.equal(current.data, undefined);
  assert.equal(current.message, "Chưa có dữ liệu đội bóng");
});

test("a failed teams query preserves the failure without substituting a sample team", async () => {
  const service = teamService({ data: null, error: { message: "unavailable" } });
  const current = await service.getCurrentTeam();
  assert.equal(current.success, false);
  assert.equal(current.error, "unavailable");
  assert.equal(current.data, undefined);
});

test("current team selection still uses real teams and recovers from stale team IDs", async () => {
  const rows = [
    { id: "first", name: "First team", slug: "first" },
    { id: "second", name: "Second team", slug: "second" },
  ];
  const result = { data: rows, error: null };
  assert.equal((await teamService(result, "second").getCurrentTeam()).data.id, "second");
  assert.equal((await teamService(result, "deleted-team").getCurrentTeam()).data.id, "first");
});

test("the app shell passes an empty team list through and keeps page content accessible", async () => {
  for (const result of [response.ok([]), response.fail("unavailable")]) {
    const { AppShell } = load("components/layout/AppShell.tsx", {
      "next/headers": { cookies: async () => ({ get: () => undefined }) },
      "@/features/auth/server": { getCurrentAccount: async () => null },
      "@/features/auth/utils": { isAdmin: () => false },
      "@/features/auth/components/Permissions": { PermissionsProvider: "permissions" },
      "@/features/team-profile/services/teamService": { getMyTeams: async () => result },
      "@/components/layout/AppShellFrame": { AppShellFrame: "shell-frame" },
    });
    const shell = await AppShell({ children: "Page content" });
    const frame = shell.props.children;
    assert.equal(frame.props.team, null);
    assert.deepEqual(frame.props.teams, []);
    assert.equal(frame.props.children, "Page content");
  }
});

test("the empty team switcher renders safely without offering a fake team", () => {
  const { TeamSwitcher } = load("components/layout/TeamSwitcher.tsx", {
    "next/navigation": { useRouter: () => ({}) },
    antd: { Drawer: () => null },
    "@ant-design/icons": {},
  });
  const html = renderToStaticMarkup(React.createElement(TeamSwitcher, { team: null, teams: [] }));
  assert.match(html, /Chưa có dữ liệu đội/);
  assert.doesNotMatch(html, /button|Pinkstorm FC|thành viên/);
});
