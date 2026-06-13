const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { loadManifest } = require("../electron/lib/skills.cjs");

function makeResourceRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "skills-manager-resources-"));
}

function writeSkill(root, id) {
  const skillDir = path.join(root, "skills", id);
  fs.mkdirSync(skillDir, { recursive: true });
  fs.writeFileSync(path.join(skillDir, "SKILL.md"), `# ${id}\n`);
}

function writeManifest(root, items) {
  fs.writeFileSync(path.join(root, "skills-manifest.json"), JSON.stringify(items, null, 2));
}

test("loads and validates a manifest with matching skill directories", () => {
  const root = makeResourceRoot();
  writeSkill(root, "demo");
  writeManifest(root, [
    {
      id: "demo",
      name: "Demo",
      description: "A demo skill.",
      category: "Test",
      tags: ["demo"],
      verified: true
    }
  ]);

  const skills = loadManifest(root);
  assert.equal(skills.length, 1);
  assert.equal(skills[0].id, "demo");
});

test("rejects duplicate skill ids", () => {
  const root = makeResourceRoot();
  writeSkill(root, "demo");
  writeManifest(root, [
    {
      id: "demo",
      name: "Demo",
      description: "A demo skill.",
      category: "Test",
      tags: ["demo"],
      verified: true
    },
    {
      id: "demo",
      name: "Demo 2",
      description: "Another demo skill.",
      category: "Test",
      tags: ["demo"],
      verified: true
    }
  ]);

  assert.throws(() => loadManifest(root), /重复的 Skill id/);
});

test("rejects a manifest item with a missing source directory", () => {
  const root = makeResourceRoot();
  writeManifest(root, [
    {
      id: "missing",
      name: "Missing",
      description: "Missing source.",
      category: "Test",
      tags: ["missing"],
      verified: true
    }
  ]);

  assert.throws(() => loadManifest(root), /缺少源目录/);
});
