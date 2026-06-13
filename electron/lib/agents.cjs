const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function resolveHome(env = process.env, platform = process.platform) {
  if (platform === "win32") {
    return env.USERPROFILE || (env.HOMEDRIVE && env.HOMEPATH ? `${env.HOMEDRIVE}${env.HOMEPATH}` : os.homedir());
  }

  return env.HOME || os.homedir();
}

function resolveAccioAccounts(home, fsModule = fs) {
  const accountsDir = path.join(home, ".accio", "accounts");
  if (!fsModule.existsSync(accountsDir)) {
    return [];
  }

  return fsModule
    .readdirSync(accountsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const accountDir = path.join(accountsDir, entry.name);
      return {
        accountId: entry.name,
        accountDir,
        mtimeMs: fsModule.statSync(accountDir).mtimeMs
      };
    })
    .sort((left, right) => right.mtimeMs - left.mtimeMs || left.accountId.localeCompare(right.accountId));
}

function buildCodexNode(home, fsModule = fs) {
  const baseDir = path.join(home, ".codex");
  const skillsDir = path.join(baseDir, "skills");

  return {
    id: "codex",
    name: "Codex",
    type: "target",
    provider: "codex",
    detected: fsModule.existsSync(baseDir),
    installable: true,
    baseDir,
    skillsDir,
    skillsDirExists: fsModule.existsSync(skillsDir)
  };
}

function buildAccioNode(home, fsModule = fs) {
  const baseDir = path.join(home, ".accio");
  const accounts = resolveAccioAccounts(home, fsModule);

  return {
    id: "accio",
    name: "Accio",
    type: "software",
    provider: "accio",
    detected: fsModule.existsSync(baseDir),
    installable: false,
    baseDir,
    skillsDirExists: false,
    children: accounts.map((account) => {
      const skillsDir = path.join(account.accountDir, "skills");

      return {
        id: `accio:account:${account.accountId}`,
        name: `账号 ${account.accountId}`,
        type: "account",
        provider: "accio",
        detected: true,
        installable: true,
        baseDir,
        skillsDir,
        skillsDirExists: fsModule.existsSync(skillsDir),
        accountId: account.accountId
      };
    })
  };
}

function buildTargetTree(options = {}) {
  const home = options.home || resolveHome(options.env, options.platform);
  const fsModule = options.fs || fs;

  return [buildCodexNode(home, fsModule), buildAccioNode(home, fsModule)];
}

function flattenInstallableTargets(nodes) {
  return nodes.flatMap((node) => {
    const children = Array.isArray(node.children) ? flattenInstallableTargets(node.children) : [];
    return node.installable ? [node, ...children] : children;
  });
}

function buildAgentTargets(options = {}) {
  return flattenInstallableTargets(buildTargetTree(options));
}

function listTargetTree(options = {}) {
  return buildTargetTree(options);
}

function listAgents(options = {}) {
  return buildAgentTargets(options);
}

function getAgentById(agentId, options = {}) {
  return buildAgentTargets(options).find((agent) => agent.id === agentId);
}

module.exports = {
  resolveHome,
  resolveAccioAccounts,
  buildTargetTree,
  flattenInstallableTargets,
  buildAgentTargets,
  listTargetTree,
  listAgents,
  getAgentById
};
