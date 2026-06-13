const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { resolveHome, buildAgentTargets, listAgents, listTargetTree, resolveAccioAccounts } = require("../electron/lib/agents.cjs");

test("resolves Windows home from USERPROFILE", () => {
  assert.equal(resolveHome({ USERPROFILE: "C:\\Users\\Ada" }, "win32"), "C:\\Users\\Ada");
});

test("resolves Windows home from drive and path fallback", () => {
  assert.equal(resolveHome({ HOMEDRIVE: "D:", HOMEPATH: "\\Users\\Ada" }, "win32"), "D:\\Users\\Ada");
});

test("resolves POSIX home from HOME", () => {
  assert.equal(resolveHome({ HOME: "/Users/ada" }, "darwin"), "/Users/ada");
  assert.equal(resolveHome({ HOME: "/home/ada" }, "linux"), "/home/ada");
});

function makeHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "skills-manager-agents-"));
}

test("builds the Codex current-user skill target", () => {
  const home = path.join("tmp", "home");
  const targets = buildAgentTargets({ home });

  const codex = targets.find((target) => target.id === "codex");
  assert.equal(codex.skillsDir, path.join(home, ".codex", "skills"));
});

test("resolves Accio to the only account-level skills directory", () => {
  const home = makeHome();
  fs.mkdirSync(path.join(home, ".accio", "accounts", "account-a"), { recursive: true });

  const accio = buildAgentTargets({ home }).find((target) => target.id === "accio:account:account-a");

  assert.equal(accio.baseDir, path.join(home, ".accio"));
  assert.equal(accio.id, "accio:account:account-a");
  assert.equal(accio.accountId, "account-a");
  assert.equal(accio.detected, true);
  assert.equal(accio.skillsDir, path.join(home, ".accio", "accounts", "account-a", "skills"));
});

test("builds Accio as a software node with account children", () => {
  const home = makeHome();
  const older = path.join(home, ".accio", "accounts", "older");
  const newer = path.join(home, ".accio", "accounts", "newer");
  fs.mkdirSync(older, { recursive: true });
  fs.mkdirSync(newer, { recursive: true });
  fs.utimesSync(older, new Date("2026-01-01T00:00:00Z"), new Date("2026-01-01T00:00:00Z"));
  fs.utimesSync(newer, new Date("2026-01-02T00:00:00Z"), new Date("2026-01-02T00:00:00Z"));

  const accounts = resolveAccioAccounts(home);
  const targetTree = listTargetTree({ home });
  const accioNode = targetTree.find((target) => target.id === "accio");
  const accioTargets = buildAgentTargets({ home }).filter((target) => target.id.startsWith("accio:"));

  assert.deepEqual(accounts.map((item) => item.accountId), ["newer", "older"]);
  assert.equal(accioNode.installable, false);
  assert.deepEqual(
    accioNode.children.map((target) => ({ id: target.id, name: target.name, installable: target.installable })),
    [
      { id: "accio:account:newer", name: "账号 newer", installable: true },
      { id: "accio:account:older", name: "账号 older", installable: true }
    ]
  );
  assert.deepEqual(
    accioTargets.map((target) => ({ id: target.id, skillsDir: target.skillsDir })),
    [
      { id: "accio:account:newer", skillsDir: path.join(newer, "skills") },
      { id: "accio:account:older", skillsDir: path.join(older, "skills") }
    ]
  );
});

test("shows Accio as a non-installable parent when no account exists", () => {
  const home = makeHome();
  fs.mkdirSync(path.join(home, ".accio", "accounts"), { recursive: true });

  const installableTargets = listAgents({ home });
  const accio = listTargetTree({ home }).find((target) => target.id === "accio");

  assert.equal(accio.baseDir, path.join(home, ".accio"));
  assert.equal(accio.detected, true);
  assert.equal(accio.installable, false);
  assert.deepEqual(accio.children, []);
  assert.equal(accio.skillsDirExists, false);
  assert.equal(installableTargets.some((target) => target.id.startsWith("accio:")), false);
});
