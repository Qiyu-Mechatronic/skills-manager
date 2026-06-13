const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { planInstall, installSkills } = require("../electron/lib/installer.cjs");

function makeFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "skills-manager-install-"));
  const resourcesRoot = path.join(root, "resources");
  const home = path.join(root, "home");
  fs.mkdirSync(path.join(resourcesRoot, "skills", "demo", "references"), { recursive: true });
  fs.writeFileSync(path.join(resourcesRoot, "skills", "demo", "SKILL.md"), "# Demo\n");
  fs.writeFileSync(path.join(resourcesRoot, "skills", "demo", "references", "note.md"), "nested\n");
  fs.writeFileSync(
    path.join(resourcesRoot, "skills-manifest.json"),
    JSON.stringify([
      {
        id: "demo",
        name: "Demo",
        description: "A demo skill.",
        category: "Test",
        tags: ["demo"],
        verified: true,
        compatibleAgents: ["codex", "accio"]
      }
    ])
  );

  return { root, resourcesRoot, home };
}

test("plans no conflict when agent exists and target skill is absent", () => {
  const { resourcesRoot, home } = makeFixture();
  fs.mkdirSync(path.join(home, ".codex"), { recursive: true });

  const plan = planInstall({ skillIds: ["demo"], agentIds: ["codex"] }, resourcesRoot, { home });

  assert.deepEqual(plan.conflicts, []);
  assert.deepEqual(plan.missingAgents, []);
});

test("plans conflicts and missing agents", () => {
  const { resourcesRoot, home } = makeFixture();
  fs.mkdirSync(path.join(home, ".codex", "skills", "demo"), { recursive: true });

  const plan = planInstall({ skillIds: ["demo"], agentIds: ["codex", "accio"] }, resourcesRoot, { home });

  assert.equal(plan.conflicts.length, 1);
  assert.equal(plan.conflicts[0].agentId, "codex");
  assert.deepEqual(plan.missingAgents, ["accio"]);
});

test("installs nested skill directories and creates missing skills folder", () => {
  const { resourcesRoot, home } = makeFixture();
  fs.mkdirSync(path.join(home, ".codex"), { recursive: true });

  const result = installSkills({ skillIds: ["demo"], agentIds: ["codex"], overwrite: false }, resourcesRoot, { home });
  const targetSkill = path.join(home, ".codex", "skills", "demo");

  assert.equal(result.installed.length, 1);
  assert.equal(result.failed.length, 0);
  assert.equal(fs.existsSync(path.join(targetSkill, "SKILL.md")), true);
  assert.equal(fs.existsSync(path.join(targetSkill, "references", "note.md")), true);
});

test("installs to the Accio account-level skills directory", () => {
  const { resourcesRoot, home } = makeFixture();
  fs.mkdirSync(path.join(home, ".accio", "accounts", "account-a"), { recursive: true });

  const result = installSkills({ skillIds: ["demo"], agentIds: ["accio:account:account-a"], overwrite: false }, resourcesRoot, { home });
  const targetSkill = path.join(home, ".accio", "accounts", "account-a", "skills", "demo");

  assert.equal(result.installed.length, 1);
  assert.equal(result.failed.length, 0);
  assert.equal(fs.existsSync(path.join(targetSkill, "SKILL.md")), true);
  assert.equal(fs.existsSync(path.join(home, ".agents", "skills", "demo")), false);
});

test("does not overwrite conflicts unless overwrite is true", () => {
  const { resourcesRoot, home } = makeFixture();
  const targetSkill = path.join(home, ".codex", "skills", "demo");
  fs.mkdirSync(targetSkill, { recursive: true });
  fs.writeFileSync(path.join(targetSkill, "SKILL.md"), "old\n");

  const blocked = installSkills({ skillIds: ["demo"], agentIds: ["codex"], overwrite: false }, resourcesRoot, { home });
  assert.equal(blocked.installed.length, 0);
  assert.equal(blocked.failed.length, 1);
  assert.equal(fs.readFileSync(path.join(targetSkill, "SKILL.md"), "utf8"), "old\n");

  const overwritten = installSkills({ skillIds: ["demo"], agentIds: ["codex"], overwrite: true }, resourcesRoot, { home });
  assert.equal(overwritten.installed.length, 1);
  assert.equal(overwritten.failed.length, 0);
  assert.equal(fs.readFileSync(path.join(targetSkill, "SKILL.md"), "utf8"), "# Demo\n");
});

test("reports failure for an undetected agent", () => {
  const { resourcesRoot, home } = makeFixture();

  const result = installSkills({ skillIds: ["demo"], agentIds: ["codex"], overwrite: false }, resourcesRoot, { home });

  assert.equal(result.installed.length, 0);
  assert.equal(result.failed.length, 1);
  assert.match(result.failed[0].reason, /未.*检测到/);
});
