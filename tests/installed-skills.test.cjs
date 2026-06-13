const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { listInstalledSkills, deleteInstalledSkill } = require("../electron/lib/installed-skills.cjs");

function makeFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "skills-manager-installed-"));
  const resourcesRoot = path.join(root, "resources");
  const home = path.join(root, "home");

  fs.mkdirSync(path.join(resourcesRoot, "skills", "pdf-review"), { recursive: true });
  fs.writeFileSync(path.join(resourcesRoot, "skills", "pdf-review", "SKILL.md"), "# PDF\n");
  fs.writeFileSync(
    path.join(resourcesRoot, "skills-manifest.json"),
    JSON.stringify([
      {
        id: "pdf-review",
        name: "PDF 审阅",
        description: "读取、检查并验证 PDF 文档。",
        category: "文档处理",
        tags: ["pdf"],
        verified: true,
        compatibleAgents: ["codex", "accio"]
      }
    ])
  );

  return { root, resourcesRoot, home };
}

test("returns an empty list when the known agent is not detected", () => {
  const { resourcesRoot, home } = makeFixture();

  const installed = listInstalledSkills({ agentId: "codex" }, resourcesRoot, { home });

  assert.deepEqual(installed, []);
});

test("returns an empty list when the skills directory does not exist", () => {
  const { resourcesRoot, home } = makeFixture();
  fs.mkdirSync(path.join(home, ".codex"), { recursive: true });

  const installed = listInstalledSkills({ agentId: "codex" }, resourcesRoot, { home });

  assert.deepEqual(installed, []);
});

test("lists first-level skill directories and ignores files", () => {
  const { resourcesRoot, home } = makeFixture();
  const skillsDir = path.join(home, ".codex", "skills");
  fs.mkdirSync(path.join(skillsDir, "pdf-review"), { recursive: true });
  fs.mkdirSync(path.join(skillsDir, "external-tool"), { recursive: true });
  fs.writeFileSync(
    path.join(skillsDir, "external-tool", "SKILL.md"),
    '---\nname: "external-tool"\ndescription: "外部 Skill 自带的描述。"\n---\n\n# External\n'
  );
  fs.writeFileSync(path.join(skillsDir, "README.md"), "not a skill directory\n");

  const installed = listInstalledSkills({ agentId: "codex" }, resourcesRoot, { home });

  assert.equal(installed.length, 2);
  assert.deepEqual(
    installed
      .map((skill) => ({ id: skill.id, name: skill.name, description: skill.description, source: skill.source }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    [
      { id: "external-tool", name: "external-tool", description: "外部 Skill 自带的描述。", source: "external" },
      { id: "pdf-review", name: "PDF 审阅", description: "读取、检查并验证 PDF 文档。", source: "verified" }
    ]
  );
});

test("lists installed skills from the Accio account-level skills directory", () => {
  const { resourcesRoot, home } = makeFixture();
  const skillsDir = path.join(home, ".accio", "accounts", "account-a", "skills");
  fs.mkdirSync(path.join(skillsDir, "pdf-review"), { recursive: true });

  const installed = listInstalledSkills({ agentId: "accio:account:account-a" }, resourcesRoot, { home });

  assert.equal(installed.length, 1);
  assert.equal(installed[0].id, "pdf-review");
  assert.equal(installed[0].path, path.join(skillsDir, "pdf-review"));
});

test("deletes a direct child skill directory", () => {
  const { home } = makeFixture();
  const target = path.join(home, ".codex", "skills", "pdf-review");
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, "SKILL.md"), "# PDF\n");

  const result = deleteInstalledSkill({ agentId: "codex", skillId: "pdf-review" }, { home });

  assert.equal(result.deleted, true);
  assert.equal(result.skillId, "pdf-review");
  assert.equal(fs.existsSync(target), false);
});

test("rejects unknown agents", () => {
  const { home } = makeFixture();

  assert.throws(() => deleteInstalledSkill({ agentId: "unknown", skillId: "demo" }, { home }), /未知的 Agent/);
});

test("rejects missing skill directories", () => {
  const { home } = makeFixture();
  fs.mkdirSync(path.join(home, ".codex", "skills"), { recursive: true });

  assert.throws(() => deleteInstalledSkill({ agentId: "codex", skillId: "missing" }, { home }), /不存在/);
});

test("rejects path traversal and leaves outside directories untouched", () => {
  const { home } = makeFixture();
  const skillsDir = path.join(home, ".codex", "skills");
  const outsideDir = path.join(home, ".codex", "outside");
  fs.mkdirSync(skillsDir, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });
  fs.writeFileSync(path.join(outsideDir, "keep.txt"), "keep\n");

  for (const skillId of ["..", "../outside", "nested/demo", path.join(skillsDir, "demo")]) {
    assert.throws(() => deleteInstalledSkill({ agentId: "codex", skillId }, { home }), /路径|直接子目录|无效/);
  }

  assert.equal(fs.existsSync(path.join(outsideDir, "keep.txt")), true);
});
