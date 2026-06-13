const fs = require("node:fs");
const path = require("node:path");
const { getAgentById } = require("./agents.cjs");
const { loadManifest } = require("./skills.cjs");

function getVerifiedSkillMap(resourcesRoot) {
  return new Map(loadManifest(resourcesRoot).map((skill) => [skill.id, skill]));
}

function readExternalSkillDescription(skillDir) {
  const skillMarkdownPath = path.join(skillDir, "SKILL.md");
  if (!fs.existsSync(skillMarkdownPath)) {
    return undefined;
  }

  const markdown = fs.readFileSync(skillMarkdownPath, "utf8");
  const frontmatterMatch = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!frontmatterMatch) {
    return undefined;
  }

  const descriptionMatch = frontmatterMatch[1].match(/^description:\s*(.+)$/m);
  if (!descriptionMatch) {
    return undefined;
  }

  return descriptionMatch[1].trim().replace(/^["']|["']$/g, "");
}

function getDetectedAgent(agentId, options = {}) {
  const agent = getAgentById(agentId, options);
  if (!agent) {
    throw new Error("未知的 Agent。");
  }

  return agent;
}

function listInstalledSkills(input, resourcesRoot, options = {}) {
  const agentId = input && input.agentId;
  const agent = getDetectedAgent(agentId, options);

  if (agent.detected === false || !fs.existsSync(agent.baseDir) || !fs.existsSync(agent.skillsDir)) {
    return [];
  }

  const verifiedSkills = getVerifiedSkillMap(resourcesRoot);

  return fs
    .readdirSync(agent.skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const verifiedSkill = verifiedSkills.get(entry.name);
      const source = verifiedSkill ? "verified" : "external";
      const skillDir = path.join(agent.skillsDir, entry.name);

      return {
        id: entry.name,
        name: verifiedSkill ? verifiedSkill.name : entry.name,
        description: verifiedSkill ? verifiedSkill.description : readExternalSkillDescription(skillDir),
        agentId: agent.id,
        path: skillDir,
        source
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name, "zh-CN"));
}

function getSafeSkillTarget(agent, skillId) {
  if (typeof skillId !== "string" || skillId.trim() === "") {
    throw new Error("Skill id 无效。");
  }

  if (path.isAbsolute(skillId) || skillId.includes("/") || skillId.includes("\\") || skillId === "." || skillId === "..") {
    throw new Error("Skill id 不能包含路径。");
  }

  const targetPath = path.join(agent.skillsDir, skillId);
  const relativePath = path.relative(agent.skillsDir, targetPath);

  if (!relativePath || relativePath.startsWith("..") || path.isAbsolute(relativePath) || path.dirname(relativePath) !== ".") {
    throw new Error("删除目标必须是 Agent Skills 目录下的直接子目录。");
  }

  return targetPath;
}

function deleteInstalledSkill(input, options = {}) {
  const agentId = input && input.agentId;
  const skillId = input && input.skillId;
  const agent = getDetectedAgent(agentId, options);
  const targetPath = getSafeSkillTarget(agent, skillId);

  if (agent.detected === false || !fs.existsSync(agent.baseDir)) {
    throw new Error("未在当前电脑上检测到该 Agent。");
  }

  if (!fs.existsSync(targetPath)) {
    throw new Error("要删除的 Skill 不存在。");
  }

  if (!fs.statSync(targetPath).isDirectory()) {
    throw new Error("删除目标不是 Skill 目录。");
  }

  fs.rmSync(targetPath, { recursive: true, force: true });

  return { deleted: true, skillId, agentId: agent.id, targetPath };
}

module.exports = {
  listInstalledSkills,
  deleteInstalledSkill,
  getSafeSkillTarget,
  readExternalSkillDescription
};
