const fs = require("node:fs");
const path = require("node:path");
const { getAgentById } = require("./agents.cjs");
const { getSkillIds, getSkillSourceDir } = require("./skills.cjs");

function normalizeInput(input) {
  const skillIds = Array.isArray(input && input.skillIds) ? [...new Set(input.skillIds)] : [];
  const agentIds = Array.isArray(input && input.agentIds) ? [...new Set(input.agentIds)] : [];

  return { skillIds, agentIds };
}

function createMissingResult(agentId) {
  return { skillId: "", agentId, reason: "未在当前电脑上检测到该 Agent。" };
}

function planInstall(input, resourcesRoot, options = {}) {
  const { skillIds, agentIds } = normalizeInput(input);
  const knownSkillIds = getSkillIds(resourcesRoot);
  const conflicts = [];
  const missingAgents = [];
  const invalidSkills = skillIds.filter((skillId) => !knownSkillIds.has(skillId));

  for (const agentId of agentIds) {
    const agent = getAgentById(agentId, options);
    if (!agent || agent.detected === false || !fs.existsSync(agent.baseDir)) {
      missingAgents.push(agentId);
      continue;
    }

    for (const skillId of skillIds) {
      if (!knownSkillIds.has(skillId)) {
        continue;
      }

      const targetPath = path.join(agent.skillsDir, skillId);
      if (fs.existsSync(targetPath)) {
        conflicts.push({ skillId, agentId, targetPath });
      }
    }
  }

  return { conflicts, missingAgents, invalidSkills };
}

function copySkillDirectory(sourceDir, targetDir, overwrite) {
  if (fs.existsSync(targetDir)) {
    if (!overwrite) {
      throw new Error("目标目录已存在同名 Skill。");
    }

    fs.rmSync(targetDir, { recursive: true, force: true });
  }

  fs.cpSync(sourceDir, targetDir, { recursive: true });
}

function installSkills(input, resourcesRoot, options = {}) {
  const { skillIds, agentIds } = normalizeInput(input);
  const overwrite = Boolean(input && input.overwrite);
  const knownSkillIds = getSkillIds(resourcesRoot);
  const installed = [];
  const failed = [];

  for (const agentId of agentIds) {
    const agent = getAgentById(agentId, options);
    if (!agent || agent.detected === false || !fs.existsSync(agent.baseDir)) {
      for (const skillId of skillIds) {
        failed.push({ ...createMissingResult(agentId), skillId });
      }
      continue;
    }

    try {
      fs.mkdirSync(agent.skillsDir, { recursive: true });
    } catch (error) {
      for (const skillId of skillIds) {
        failed.push({ skillId, agentId, reason: `无法创建 Skills 目录：${error.message}` });
      }
      continue;
    }

    for (const skillId of skillIds) {
      if (!knownSkillIds.has(skillId)) {
        failed.push({ skillId, agentId, reason: "该 Skill 不在已验证清单中。" });
        continue;
      }

      const sourceDir = getSkillSourceDir(resourcesRoot, skillId);
      const targetPath = path.join(agent.skillsDir, skillId);

      try {
        copySkillDirectory(sourceDir, targetPath, overwrite);
        installed.push({ skillId, agentId, targetPath });
      } catch (error) {
        failed.push({ skillId, agentId, reason: error.message });
      }
    }
  }

  return { installed, failed };
}

module.exports = {
  normalizeInput,
  planInstall,
  installSkills,
  copySkillDirectory
};
