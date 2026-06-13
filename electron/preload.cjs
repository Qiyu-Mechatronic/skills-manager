const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("skillsManager", {
  listSkills: () => ipcRenderer.invoke("skills:list"),
  listAgents: () => ipcRenderer.invoke("agents:list"),
  listTargetTree: () => ipcRenderer.invoke("targets:tree"),
  planInstall: (input) => ipcRenderer.invoke("install:plan", input),
  install: (input) => ipcRenderer.invoke("install:run", input),
  listInstalledSkills: (input) => ipcRenderer.invoke("installed:list", input),
  deleteInstalledSkill: (input) => ipcRenderer.invoke("installed:delete", input)
});
