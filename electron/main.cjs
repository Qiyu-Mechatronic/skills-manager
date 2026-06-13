const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { listSkills } = require("./lib/skills.cjs");
const { listAgents, listTargetTree } = require("./lib/agents.cjs");
const { planInstall, installSkills } = require("./lib/installer.cjs");
const { listInstalledSkills, deleteInstalledSkill } = require("./lib/installed-skills.cjs");

const isDev = !app.isPackaged;

function getResourcesRoot() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "resources");
  }

  return path.join(__dirname, "..", "resources");
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 920,
    minHeight: 620,
    title: "Skills 管理器",
    backgroundColor: "#f7f8fb",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || "http://127.0.0.1:5173");
  } else {
    mainWindow.loadURL(pathToFileURL(path.join(__dirname, "..", "dist", "index.html")).toString());
  }
}

app.whenReady().then(() => {
  ipcMain.handle("skills:list", () => listSkills(getResourcesRoot()));
  ipcMain.handle("agents:list", () => listAgents());
  ipcMain.handle("targets:tree", () => listTargetTree());
  ipcMain.handle("install:plan", (_event, input) => planInstall(input, getResourcesRoot()));
  ipcMain.handle("install:run", (_event, input) => installSkills(input, getResourcesRoot()));
  ipcMain.handle("installed:list", (_event, input) => listInstalledSkills(input, getResourcesRoot()));
  ipcMain.handle("installed:delete", (_event, input) => deleteInstalledSkill(input));

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
