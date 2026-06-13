import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import type {
  AgentId,
  AgentStatus,
  InstalledSkill,
  InstallPlan,
  InstallResult,
  SkillManifestItem,
  TargetNode
} from "./types";
import "./styles.css";

type ActiveTab = "install" | "manage";
type ModalStep = "target" | "conflict" | "delete" | null;

function classNames(...names: Array<string | false | undefined>) {
  return names.filter(Boolean).join(" ");
}

function getTargetIcon(provider: TargetNode["provider"]) {
  return provider === "codex" ? "Cx" : "Ac";
}

function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("install");
  const [skills, setSkills] = useState<SkillManifestItem[]>([]);
  const [targetTree, setTargetTree] = useState<TargetNode[]>([]);
  const [agents, setAgents] = useState<AgentStatus[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<Set<string>>(new Set());
  const [selectedAgents, setSelectedAgents] = useState<Set<AgentId>>(new Set());
  const [category, setCategory] = useState("全部");
  const [search, setSearch] = useState("");
  const [managedAgentId, setManagedAgentId] = useState<AgentId | null>(null);
  const [installedSkills, setInstalledSkills] = useState<InstalledSkill[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<InstalledSkill | null>(null);
  const [modalStep, setModalStep] = useState<ModalStep>(null);
  const [installPlan, setInstallPlan] = useState<InstallPlan | null>(null);
  const [installResult, setInstallResult] = useState<InstallResult | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingInstalled, setLoadingInstalled] = useState(false);

  useEffect(() => {
    async function boot() {
      try {
        const [skillList, agentList, tree] = await Promise.all([
          window.skillsManager.listSkills(),
          window.skillsManager.listAgents(),
          window.skillsManager.listTargetTree()
        ]);
        setSkills(skillList);
        setAgents(agentList);
        setTargetTree(tree);

        const firstDetected = agentList.find((agent) => agent.detected);
        if (firstDetected) {
          setSelectedAgents(new Set([firstDetected.id]));
          setManagedAgentId(firstDetected.id);
        }
      } catch (bootError) {
        setError(bootError instanceof Error ? bootError.message : "无法加载 Skills 列表。");
      }
    }

    boot();
  }, []);

  useEffect(() => {
    if (activeTab === "manage" && managedAgentId) {
      void refreshInstalledSkills(managedAgentId);
    }
  }, [activeTab, managedAgentId]);

  const categories = useMemo(() => {
    return [
      "全部",
      ...Array.from(new Set(skills.map((skill) => skill.category))).sort((left, right) =>
        left.localeCompare(right, "zh-CN")
      )
    ];
  }, [skills]);

  const filteredSkills = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return skills.filter((skill) => {
      const matchesCategory = category === "全部" || skill.category === category;
      const haystack = [skill.name, skill.description, skill.category, ...skill.tags].join(" ").toLowerCase();
      return matchesCategory && (!normalizedSearch || haystack.includes(normalizedSearch));
    });
  }, [category, search, skills]);

  const selectedSkillItems = useMemo(() => {
    return skills.filter((skill) => selectedSkills.has(skill.id));
  }, [selectedSkills, skills]);

  const selectedAgentItems = useMemo(() => {
    return agents.filter((agent) => selectedAgents.has(agent.id));
  }, [agents, selectedAgents]);

  const managedAgent = useMemo(() => {
    return managedAgentId ? agents.find((agent) => agent.id === managedAgentId) || null : null;
  }, [managedAgentId, agents]);

  async function refreshTargets() {
    const [agentList, tree] = await Promise.all([window.skillsManager.listAgents(), window.skillsManager.listTargetTree()]);
    setAgents(agentList);
    setTargetTree(tree);

    const firstDetected = agentList.find((agent) => agent.detected);
    if (!managedAgentId && firstDetected) {
      setManagedAgentId(firstDetected.id);
    }

    if (managedAgentId && !agentList.some((agent) => agent.id === managedAgentId)) {
      setManagedAgentId(firstDetected ? firstDetected.id : null);
    }

    return agentList;
  }

  async function refreshInstalledSkills(agentId = managedAgentId) {
    if (!agentId) {
      setInstalledSkills([]);
      return;
    }

    setLoadingInstalled(true);
    setError("");

    try {
      const items = await window.skillsManager.listInstalledSkills({ agentId });
      setInstalledSkills(items);
    } catch (installedError) {
      setInstalledSkills([]);
      setError(installedError instanceof Error ? installedError.message : "无法读取已安装 Skills。");
    } finally {
      setLoadingInstalled(false);
    }
  }

  function toggleSkill(skillId: string) {
    setInstallResult(null);
    setStatusMessage("");
    setSelectedSkills((current) => {
      const next = new Set(current);
      if (next.has(skillId)) {
        next.delete(skillId);
      } else {
        next.add(skillId);
      }
      return next;
    });
  }

  function toggleAgent(agentId: AgentId) {
    setSelectedAgents((current) => {
      const next = new Set(current);
      if (next.has(agentId)) {
        next.delete(agentId);
      } else {
        next.add(agentId);
      }
      return next;
    });
  }

  function openTargetModal() {
    setError("");
    setStatusMessage("");
    setInstallResult(null);
    setInstallPlan(null);
    setModalStep("target");
  }

  function openDeleteModal(skill: InstalledSkill) {
    setDeleteTarget(skill);
    setModalStep("delete");
    setError("");
    setStatusMessage("");
  }

  async function planSelectedInstall() {
    setBusy(true);
    setError("");

    try {
      const plan = await window.skillsManager.planInstall({
        skillIds: Array.from(selectedSkills),
        agentIds: Array.from(selectedAgents)
      });
      setInstallPlan(plan);

      if (plan.conflicts.length > 0) {
        setModalStep("conflict");
        return;
      }

      await runInstall(false);
    } catch (planError) {
      setError(planError instanceof Error ? planError.message : "无法生成安装计划。");
    } finally {
      setBusy(false);
    }
  }

  async function runInstall(overwrite: boolean) {
    setBusy(true);
    setError("");

    try {
      const result = await window.skillsManager.install({
        skillIds: Array.from(selectedSkills),
        agentIds: Array.from(selectedAgents),
        overwrite
      });
      setInstallResult(result);
      setModalStep(null);
      setInstallPlan(null);
      await refreshTargets();

      if (managedAgentId && selectedAgents.has(managedAgentId)) {
        await refreshInstalledSkills(managedAgentId);
      }
    } catch (installError) {
      setError(installError instanceof Error ? installError.message : "安装失败。");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteInstalledSkill() {
    if (!deleteTarget) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      await window.skillsManager.deleteInstalledSkill({
        agentId: deleteTarget.agentId,
        skillId: deleteTarget.id
      });
      setStatusMessage(`已删除 ${deleteTarget.name}。`);
      setModalStep(null);
      setDeleteTarget(null);
      await refreshInstalledSkills(deleteTarget.agentId);
      await refreshTargets();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "删除失败。");
    } finally {
      setBusy(false);
    }
  }

  const canOpenInstall = selectedSkills.size > 0;
  const canInstall =
    selectedAgents.size > 0 && selectedAgentItems.length === selectedAgents.size && selectedAgentItems.every((agent) => agent.detected);

  return (
    <main className="app-root">
      <header className="app-header">
        <div>
          <p className="eyebrow">已验证技能库</p>
          <h1>Skills 管理器</h1>
          <p className="summary">为 Codex、Accio 等本地软件安装和管理可信 Skills。</p>
        </div>

        <nav className="top-tabs" aria-label="主功能">
          <button className={classNames("top-tab", activeTab === "install" && "active")} onClick={() => setActiveTab("install")}>
            安装 Skills
          </button>
          <button className={classNames("top-tab", activeTab === "manage" && "active")} onClick={() => setActiveTab("manage")}>
            管理已安装
          </button>
        </nav>
      </header>

      <section className="content">
        {activeTab === "install" ? (
          <InstallView
            skills={filteredSkills}
            allSkillsCount={skills.length}
            selectedSkills={selectedSkills}
            categories={categories}
            category={category}
            search={search}
            busy={busy}
            onCategoryChange={setCategory}
            onSearchChange={setSearch}
            onToggleSkill={toggleSkill}
            onOpenInstall={openTargetModal}
          />
        ) : (
          <ManageView
            targetTree={targetTree}
            agents={agents}
            managedAgent={managedAgent}
            managedAgentId={managedAgentId}
            installedSkills={installedSkills}
            loading={loadingInstalled}
            onSelectAgent={setManagedAgentId}
            onRefresh={() => void refreshInstalledSkills(managedAgentId)}
            onDelete={openDeleteModal}
          />
        )}

        {error && <div className="notice error floating-notice">{error}</div>}

        {statusMessage && <div className="notice success floating-notice">{statusMessage}</div>}

        {installResult && (
          <div className="notice success floating-notice">
            已安装 {installResult.installed.length} 项。
            {installResult.failed.length > 0 && ` ${installResult.failed.length} 项失败。`}
          </div>
        )}
      </section>

      {modalStep === "target" && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="install-title">
            <header>
              <p className="eyebrow">安装目标</p>
              <h2 id="install-title">选择要安装到的位置</h2>
            </header>

            <div className="selected-summary">{selectedSkillItems.map((skill) => skill.name).join("、")}</div>

            <TargetPicker targetTree={targetTree} agents={agents} selectedAgents={selectedAgents} onToggleAgent={toggleAgent} />

            <footer className="modal-actions">
              <button className="secondary-action" onClick={() => setModalStep(null)} disabled={busy}>
                取消
              </button>
              <button className="primary-action" onClick={planSelectedInstall} disabled={!canInstall || busy}>
                确认安装
              </button>
            </footer>
          </section>
        </div>
      )}

      {modalStep === "conflict" && installPlan && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="conflict-title">
            <header>
              <p className="eyebrow">需要覆盖确认</p>
              <h2 id="conflict-title">目标目录已有同名 Skill</h2>
            </header>

            <div className="conflict-list">
              {installPlan.conflicts.map((conflict) => (
                <div key={`${conflict.agentId}-${conflict.skillId}`}>
                  <strong>{conflict.skillId}</strong>
                  <span>{conflict.targetPath}</span>
                </div>
              ))}
            </div>

            <footer className="modal-actions">
              <button className="secondary-action" onClick={() => setModalStep("target")} disabled={busy}>
                返回
              </button>
              <button className="primary-action" onClick={() => runInstall(true)} disabled={busy}>
                覆盖并安装
              </button>
            </footer>
          </section>
        </div>
      )}

      {modalStep === "delete" && deleteTarget && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="delete-title">
            <header>
              <p className="eyebrow">删除确认</p>
              <h2 id="delete-title">删除已安装 Skill</h2>
            </header>

            <div className="selected-summary">
              将从 {deleteTarget.agentId} 删除 <strong>{deleteTarget.name}</strong>
              <small>{deleteTarget.path}</small>
            </div>

            <footer className="modal-actions">
              <button className="secondary-action" onClick={() => setModalStep(null)} disabled={busy}>
                取消
              </button>
              <button className="danger-action" onClick={confirmDeleteInstalledSkill} disabled={busy}>
                确认删除
              </button>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}

type InstallViewProps = {
  skills: SkillManifestItem[];
  allSkillsCount: number;
  selectedSkills: Set<string>;
  categories: string[];
  category: string;
  search: string;
  busy: boolean;
  onCategoryChange: (category: string) => void;
  onSearchChange: (search: string) => void;
  onToggleSkill: (skillId: string) => void;
  onOpenInstall: () => void;
};

function InstallView({
  skills,
  allSkillsCount,
  selectedSkills,
  categories,
  category,
  search,
  busy,
  onCategoryChange,
  onSearchChange,
  onToggleSkill,
  onOpenInstall
}: InstallViewProps) {
  return (
    <div className="page-layout">
      <aside className="summary-panel">
        <div className="metric-grid">
          <div>
            <strong>{allSkillsCount}</strong>
            <span>个 Skills</span>
          </div>
          <div>
            <strong>{selectedSkills.size}</strong>
            <span>已选择</span>
          </div>
        </div>
        <button className="primary-action full-width" disabled={selectedSkills.size === 0 || busy} onClick={onOpenInstall}>
          安装已选择
        </button>
      </aside>

      <section className="main-panel">
        <div className="toolbar">
          <div className="search-wrap">
            <label htmlFor="skill-search">搜索</label>
            <input
              id="skill-search"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="名称、标签或描述"
            />
          </div>
          <div className="category-tabs" role="tablist" aria-label="Skill 分类">
            {categories.map((item) => (
              <button key={item} className={classNames("tab", category === item && "active")} onClick={() => onCategoryChange(item)}>
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="skill-grid">
          {skills.map((skill) => {
            const selected = selectedSkills.has(skill.id);
            return (
              <button
                key={skill.id}
                className={classNames("skill-card", selected && "selected")}
                onClick={() => onToggleSkill(skill.id)}
              >
                <span className="card-topline">
                  <span>{skill.category}</span>
                  <span>{skill.version || "v1"}</span>
                </span>
                <strong>{skill.name}</strong>
                <span className="description">{skill.description}</span>
                <span className="tag-row">
                  {skill.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

type ManageViewProps = {
  targetTree: TargetNode[];
  agents: AgentStatus[];
  managedAgent: AgentStatus | null;
  managedAgentId: AgentId | null;
  installedSkills: InstalledSkill[];
  loading: boolean;
  onSelectAgent: (agentId: AgentId) => void;
  onRefresh: () => void;
  onDelete: (skill: InstalledSkill) => void;
};

function ManageView({
  targetTree,
  agents,
  managedAgent,
  managedAgentId,
  installedSkills,
  loading,
  onSelectAgent,
  onRefresh,
  onDelete
}: ManageViewProps) {
  return (
    <div className="manage-layout">
      <aside className="target-sidebar">
        <h2>本地目标</h2>
        <TargetList targetTree={targetTree} agents={agents} selectedAgentId={managedAgentId} onSelectAgent={onSelectAgent} />
      </aside>

      <InstalledSkillsPanel agent={managedAgent} installedSkills={installedSkills} loading={loading} onRefresh={onRefresh} onDelete={onDelete} />
    </div>
  );
}

type TargetListProps = {
  targetTree: TargetNode[];
  agents: AgentStatus[];
  selectedAgentId: AgentId | null;
  onSelectAgent: (agentId: AgentId) => void;
};

function TargetList({ targetTree, agents, selectedAgentId, onSelectAgent }: TargetListProps) {
  const agentMap = useMemo(() => new Map(agents.map((agent) => [agent.id, agent])), [agents]);

  return (
    <div className="manage-target-list">
      {targetTree.map((node) => {
        if (node.installable) {
          const agent = agentMap.get(node.id as AgentId);
          return agent ? (
            <TargetListButton key={node.id} agent={agent} active={selectedAgentId === agent.id} onSelectAgent={onSelectAgent} />
          ) : null;
        }

        return (
          <div key={node.id} className="target-group">
            <div className="target-group-title">
              <span className="agent-mark small">{getTargetIcon(node.provider)}</span>
              <span>
                <strong>{node.name}</strong>
                <small>{node.children && node.children.length > 0 ? `${node.children.length} 个账号` : "暂无账号"}</small>
              </span>
            </div>
            <div className="target-group-children">
              {(node.children || []).map((child) => {
                const agent = agentMap.get(child.id as AgentId);
                return agent ? (
                  <TargetListButton key={child.id} agent={agent} active={selectedAgentId === agent.id} onSelectAgent={onSelectAgent} />
                ) : null;
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

type TargetListButtonProps = {
  agent: AgentStatus;
  active: boolean;
  onSelectAgent: (agentId: AgentId) => void;
};

function TargetListButton({ agent, active, onSelectAgent }: TargetListButtonProps) {
  return (
    <button className={classNames("manage-target-row", active && "active")} onClick={() => onSelectAgent(agent.id)}>
      <span className="agent-mark small">{getTargetIcon(agent.provider)}</span>
      <span>
        <strong>{agent.name}</strong>
        <small>{agent.detected ? agent.skillsDir : "未检测到"}</small>
      </span>
    </button>
  );
}

type TargetPickerProps = {
  targetTree: TargetNode[];
  agents: AgentStatus[];
  selectedAgents: Set<AgentId>;
  onToggleAgent: (agentId: AgentId) => void;
};

function TargetPicker({ targetTree, agents, selectedAgents, onToggleAgent }: TargetPickerProps) {
  const agentMap = useMemo(() => new Map(agents.map((agent) => [agent.id, agent])), [agents]);

  return (
    <div className="target-list">
      {targetTree.map((node) => {
        if (node.installable) {
          const agent = agentMap.get(node.id as AgentId);
          return agent ? (
            <TargetCheckbox key={node.id} agent={agent} checked={selectedAgents.has(agent.id)} onToggleAgent={onToggleAgent} />
          ) : null;
        }

        return (
          <div key={node.id} className="picker-group">
            <div className="picker-group-title">{node.name}</div>
            {(node.children || []).map((child) => {
              const agent = agentMap.get(child.id as AgentId);
              return agent ? (
                <TargetCheckbox key={child.id} agent={agent} checked={selectedAgents.has(agent.id)} onToggleAgent={onToggleAgent} />
              ) : null;
            })}
          </div>
        );
      })}
    </div>
  );
}

type TargetCheckboxProps = {
  agent: AgentStatus;
  checked: boolean;
  onToggleAgent: (agentId: AgentId) => void;
};

function TargetCheckbox({ agent, checked, onToggleAgent }: TargetCheckboxProps) {
  return (
    <label className={classNames("target-row", !agent.detected && "disabled")}>
      <input type="checkbox" disabled={!agent.detected} checked={checked} onChange={() => onToggleAgent(agent.id)} />
      <span className="agent-mark">{getTargetIcon(agent.provider)}</span>
      <span>
        <strong>{agent.name}</strong>
        <small>{agent.detected ? agent.skillsDir : `未找到 ${agent.baseDir}`}</small>
      </span>
    </label>
  );
}

type InstalledSkillsPanelProps = {
  agent: AgentStatus | null;
  installedSkills: InstalledSkill[];
  loading: boolean;
  onRefresh: () => void;
  onDelete: (skill: InstalledSkill) => void;
};

function InstalledSkillsPanel({ agent, installedSkills, loading, onRefresh, onDelete }: InstalledSkillsPanelProps) {
  if (!agent) {
    return <section className="main-panel empty-state">请选择一个本地目标。</section>;
  }

  return (
    <section className="main-panel agent-detail">
      <div className="detail-header">
        <div>
          <p className="eyebrow">Skills 管理</p>
          <h2>{agent.name}</h2>
          <p>{agent.detected ? agent.skillsDir : "当前电脑未检测到该目标。"}</p>
        </div>
        <div className="detail-actions">
          <button className="primary-action" onClick={onRefresh} disabled={!agent.detected || loading}>
            刷新
          </button>
        </div>
      </div>

      <div className="detail-metrics">
        <div>
          <strong>{agent.detected ? "已检测到" : "未检测到"}</strong>
          <span>目标状态</span>
        </div>
        <div>
          <strong>{agent.skillsDirExists ? "已存在" : "未创建"}</strong>
          <span>Skills 目录</span>
        </div>
        <div>
          <strong>{installedSkills.length}</strong>
          <span>已安装 Skills</span>
        </div>
      </div>

      {!agent.detected && <div className="empty-state">未找到 {agent.baseDir}，暂时无法管理该目标的 Skills。</div>}

      {agent.detected && loading && <div className="empty-state">正在读取已安装 Skills...</div>}

      {agent.detected && !loading && installedSkills.length === 0 && (
        <div className="empty-state">这个目标还没有安装任何 Skills。</div>
      )}

      {agent.detected && !loading && installedSkills.length > 0 && (
        <div className="installed-list">
          {installedSkills.map((skill) => (
            <div key={skill.id} className="installed-row">
              <div>
                <div className="installed-title">
                  <strong>{skill.name}</strong>
                  <span className={classNames("source-pill", skill.source)}>{skill.source === "verified" ? "已验证" : "外部"}</span>
                </div>
                {skill.description && <p>{skill.description}</p>}
                <small>{skill.path}</small>
              </div>
              <button className="danger-action" onClick={() => onDelete(skill)}>
                删除
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
