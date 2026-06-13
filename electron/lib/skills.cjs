const fs = require("node:fs");
const path = require("node:path");

const VALID_AGENT_IDS = new Set(["codex", "accio"]);

function manifestPath(resourcesRoot) {
  return path.join(resourcesRoot, "skills-manifest.json");
}

function skillsRoot(resourcesRoot) {
  return path.join(resourcesRoot, "skills");
}

function assertString(value, field, skillHint) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`Skill ${skillHint} 的 ${field} 字段无效。`);
  }
}

function validateSkillItem(item, seenIds, resourcesRoot) {
  const skillHint = item && item.id ? `"${item.id}"` : "entry";

  assertString(item.id, "id", skillHint);
  assertString(item.name, "name", skillHint);
  assertString(item.description, "description", skillHint);
  assertString(item.category, "category", skillHint);

  if (seenIds.has(item.id)) {
    throw new Error(`存在重复的 Skill id "${item.id}"。`);
  }

  if (!Array.isArray(item.tags) || item.tags.some((tag) => typeof tag !== "string" || tag.trim() === "")) {
    throw new Error(`Skill "${item.id}" 的 tags 字段无效。`);
  }

  if (item.verified !== true) {
    throw new Error(`Skill "${item.id}" 必须标记为已验证。`);
  }

  if (
    item.compatibleAgents !== undefined &&
    (!Array.isArray(item.compatibleAgents) || item.compatibleAgents.some((agentId) => !VALID_AGENT_IDS.has(agentId)))
  ) {
    throw new Error(`Skill "${item.id}" 的 compatibleAgents 字段无效。`);
  }

  const sourceDir = getSkillSourceDir(resourcesRoot, item.id);
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Skill "${item.id}" 缺少源目录：${sourceDir}`);
  }

  if (!fs.existsSync(path.join(sourceDir, "SKILL.md"))) {
    throw new Error(`Skill "${item.id}" 缺少 SKILL.md。`);
  }

  seenIds.add(item.id);
}

function loadManifest(resourcesRoot) {
  const raw = fs.readFileSync(manifestPath(resourcesRoot), "utf8");
  const parsed = JSON.parse(raw);

  if (!Array.isArray(parsed)) {
    throw new Error("skills-manifest.json 必须是数组。");
  }

  const seenIds = new Set();
  parsed.forEach((item) => validateSkillItem(item, seenIds, resourcesRoot));

  return parsed;
}

function listSkills(resourcesRoot) {
  return loadManifest(resourcesRoot);
}

function getSkillSourceDir(resourcesRoot, skillId) {
  return path.join(skillsRoot(resourcesRoot), skillId);
}

function getSkillIds(resourcesRoot) {
  return new Set(loadManifest(resourcesRoot).map((skill) => skill.id));
}

module.exports = {
  VALID_AGENT_IDS,
  manifestPath,
  skillsRoot,
  loadManifest,
  listSkills,
  getSkillSourceDir,
  getSkillIds
};
