import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
function load(file, mocks = {}) {
  const compiled = ts.transpileModule(
    readFileSync(new URL("../src/" + file, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    },
  ).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", compiled)(
    (name) => {
      if (name in mocks) return mocks[name];
      assert.ok(!name.startsWith("@/"), "Unexpected dependency: " + name);
      return require(name);
    },
    module,
    module.exports,
  );
  return module.exports;
}

// Drive real component event handlers with deterministic hooks and mocked HTTP.
// No browser, Supabase client, server or real database is used.
function harness(file, name, props, mocks = {}) {
  const slots = [];
  let cursor = 0;
  const effects = [];
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
      return [
        slots[index],
        (next) => {
          slots[index] = typeof next === "function" ? next(slots[index]) : next;
        },
      ];
    },
    useMemo: (fn) => fn(),
    useEffect: (fn) => {
      effects.push(fn);
    },
  };
  const component = load(file, { react, ...mocks })[name];
  return {
    render() {
      cursor = 0;
      effects.length = 0;
      return component(props);
    },
    async mount() {
      this.render();
      const cleanups = effects.map((effect) => effect());
      await new Promise(setImmediate);
      return cleanups;
    },
  };
}
function findAll(tree, type) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return tree.flatMap((node) => findAll(node, type));
  return [...(tree.type === type ? [tree] : []), ...findAll(tree.props?.children, type)];
}
function http(t, handler) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url, ...options });
    return handler(url, options);
  };
  t.after(() => {
    globalThis.fetch = original;
  });
  return calls;
}
const json = (data, success = true) => ({
  ok: success,
  json: async () => ({ success, data, message: success ? undefined : "Không thể lưu" }),
});
const format = load("lib/utils/format.ts");

function matchForm() {
  const navigation = [];
  const app = harness(
    "features/matches/components/MatchForm.tsx",
    "MatchForm",
    {
      teamId: "team",
      mode: "edit",
      matchId: "match",
      showCostFields: true,
      recalculateSplitOnSuccess: true,
      initialParticipantMemberIds: ["member"],
      initialValues: {
        opponentName: "Opponent",
        date: "2026-12-15",
        time: "19:15",
        venueName: "Pitch",
        pitchCost: "700000",
      },
    },
    {
      "next/navigation": {
        useRouter: () => ({
          push: (path) => navigation.push(path),
          refresh: () => navigation.push("refresh"),
        }),
      },
      antd: { Button: "Button", Checkbox: "Checkbox", Space: "Space", Tag: "Tag" },
      "@/components/common/LogoLoading": { LogoLoading: "LogoLoading" },
      "@/components/common/MoneyInput": { MoneyInput: "MoneyInput" },
      "@/features/matches/components/ParticipantFields": { ParticipantFields: "ParticipantFields" },
      "@/features/matches/guestTypes": load("features/matches/guestTypes.ts"),
      "@/features/matches/components/GoalScorersDialog": { GoalScorersDialog: "GoalScorersDialog" },
      "@/features/matches/components/ZaloVoteCard": { ZaloVoteDialog: "ZaloVoteDialog" },
      "@/lib/utils/format": format,
    },
  );
  return { app, navigation };
}

test("cost/split success opens goals afterward; skipping navigates without submitting costs again", async (t) => {
  const calls = http(t, () => json({ id: "match" }));
  const { app, navigation } = matchForm();
  let tree = app.render();
  assert.equal(findAll(tree, "GoalScorersDialog").length, 0);
  const save = findAll(tree, "Button").find((node) => node.props.type === "primary");
  assert.equal(save.props.disabled, false);
  const promise = save.props.onClick();
  tree = app.render();
  assert.equal(findAll(tree, "GoalScorersDialog").length, 0);
  await promise;
  const dialog = app.render();
  assert.equal(dialog.type, "GoalScorersDialog");
  assert.equal(dialog.props.afterPayment, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "PATCH");
  const body = JSON.parse(calls[0].body);
  assert.equal(body.pitchCost, 700000);
  assert.equal(body.recalculateSplit, true);
  assert.ok(!("scorers" in body));
  assert.deepEqual(navigation, []);
  dialog.props.onFinish();
  assert.deepEqual(navigation, ["/matches/match", "refresh"]);
  assert.equal(calls.length, 1);
});

test("failed cost/split save keeps the form and never opens a scorer dialog", async (t) => {
  http(t, () => json(undefined, false));
  const { app, navigation } = matchForm();
  await findAll(app.render(), "Button")
    .find((node) => node.props.type === "primary")
    .props.onClick();
  assert.equal(findAll(app.render(), "GoalScorersDialog").length, 0);
  assert.deepEqual(navigation, []);
});

const participants = [
  { id: "first", name: "First", eligible: true },
  { id: "second", name: "Second", eligible: true },
];
function scorerDialog() {
  let finished = 0;
  return {
    finished: () => finished,
    app: harness(
      "features/matches/components/GoalScorersDialog.tsx",
      "GoalScorersDialog",
      {
        teamId: "team",
        matchId: "match",
        afterPayment: true,
        onFinish: () => finished++,
      },
      {
        antd: {
          Button: "Button",
          InputNumber: "InputNumber",
          Modal: "Modal",
          Radio: { Group: "RadioGroup" },
          Select: "Select",
          message: { success() {} },
        },
        "@/components/common/LogoLoading": { LogoLoading: "LogoLoading" },
      },
    ),
  };
}
function footerButton(tree, key) {
  return tree.props.footer.find((button) => button.key === key);
}

test("selected players default to one goal, presets/custom counts save separately and retry keeps selections", async (t) => {
  let rejectSave = true;
  const calls = http(t, (_url, options) =>
    options.method === "PUT"
      ? json(true, !rejectSave)
      : json({ homeScore: 20, participants, scorers: [] }),
  );
  const { app, finished } = scorerDialog();
  const cleanups = await app.mount();
  t.after(() => cleanups.forEach((cleanup) => cleanup?.()));
  let tree = app.render();
  findAll(tree, "Select")[0].props.onChange(["first", "second"]);
  tree = app.render();
  assert.deepEqual(
    findAll(tree, "RadioGroup").map((node) => node.props.value),
    [1, 1],
  );
  findAll(tree, "RadioGroup")[0].props.onChange({ target: { value: 5 } });
  tree = app.render();
  findAll(tree, "RadioGroup")[1].props.onChange({ target: { value: "custom" } });
  tree = app.render();
  assert.equal(footerButton(tree, "save").props.disabled, true);
  findAll(tree, "InputNumber")[0].props.onChange(9);
  tree = app.render();
  assert.equal(footerButton(tree, "save").props.disabled, false);
  await footerButton(tree, "save").props.onClick();
  assert.equal(finished(), 0);
  tree = app.render();
  assert.deepEqual(
    findAll(tree, "RadioGroup").map((node) => node.props.value),
    [5, "custom"],
  );
  assert.equal(findAll(tree, "InputNumber")[0].props.value, 9);
  rejectSave = false;
  await footerButton(tree, "save").props.onClick();
  assert.equal(finished(), 1);
  assert.ok(calls.every((call) => call.url.endsWith("/goal-scorers")));
  assert.deepEqual(JSON.parse(calls.at(-1).body), {
    scorers: [
      { participantId: "first", goals: 5 },
      { participantId: "second", goals: 9 },
    ],
  });
});

test("a goalless result needs no scorer selection or write", async (t) => {
  const calls = http(t, () => json({ homeScore: 0, participants, scorers: [] }));
  const { app, finished } = scorerDialog();
  const cleanups = await app.mount();
  t.after(() => cleanups.forEach((cleanup) => cleanup?.()));
  const tree = app.render();
  assert.equal(findAll(tree, "Select").length, 0);
  assert.equal(footerButton(tree, "save"), undefined);
  footerButton(tree, "skip").props.onClick();
  assert.equal(finished(), 1);
  assert.equal(calls.length, 1);
});

test("exceeding the score blocks save and skipping makes no writes", async (t) => {
  const calls = http(t, () => json({ homeScore: 1, participants, scorers: [] }));
  const { app, finished } = scorerDialog();
  const cleanups = await app.mount();
  t.after(() => cleanups.forEach((cleanup) => cleanup?.()));
  findAll(app.render(), "Select")[0].props.onChange(["first", "second"]);
  const tree = app.render();
  assert.equal(footerButton(tree, "save").props.disabled, true);
  footerButton(tree, "skip").props.onClick();
  assert.equal(finished(), 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, undefined);
});
