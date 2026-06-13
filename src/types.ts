export type AgentId = "codex" | `accio:account:${string}`;
export type CompatibleAgent = "codex" | "accio";

export type SkillManifestItem = {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  version?: string;
  verified: true;
  compatibleAgents?: CompatibleAgent[];
};

export type AgentTarget = {
  id: AgentId;
  name: string;
  type: "target" | "account";
  provider: CompatibleAgent;
  baseDir: string;
  skillsDir: string;
  accountId?: string;
  installable: true;
};

export type AgentStatus = AgentTarget & {
  detected: boolean;
  skillsDirExists: boolean;
};

export type TargetNode = {
  id: string;
  name: string;
  type: "software" | "account" | "target";
  provider: CompatibleAgent;
  detected: boolean;
  installable: boolean;
  baseDir?: string;
  skillsDir?: string;
  skillsDirExists?: boolean;
  accountId?: string;
  children?: TargetNode[];
};

export type InstallPlan = {
  conflicts: Array<{ skillId: string; agentId: AgentId; targetPath: string }>;
  missingAgents: string[];
  invalidSkills?: string[];
};

export type InstallResult = {
  installed: Array<{ skillId: string; agentId: AgentId; targetPath: string }>;
  failed: Array<{ skillId: string; agentId: AgentId; reason: string }>;
};

export type InstalledSkill = {
  id: string;
  name: string;
  description?: string;
  agentId: AgentId;
  path: string;
  source: "verified" | "external";
};

export type SkillsManagerApi = {
  listSkills(): Promise<SkillManifestItem[]>;
  listAgents(): Promise<AgentStatus[]>;
  listTargetTree(): Promise<TargetNode[]>;
  planInstall(input: { skillIds: string[]; agentIds: AgentId[] }): Promise<InstallPlan>;
  install(input: { skillIds: string[]; agentIds: AgentId[]; overwrite: boolean }): Promise<InstallResult>;
  listInstalledSkills(input: { agentId: AgentId }): Promise<InstalledSkill[]>;
  deleteInstalledSkill(input: {
    agentId: AgentId;
    skillId: string;
  }): Promise<{ deleted: true; skillId: string; agentId: AgentId; targetPath: string }>;
};
