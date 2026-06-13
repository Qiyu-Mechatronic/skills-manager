import type { SkillsManagerApi } from "./types";

declare global {
  interface Window {
    skillsManager: SkillsManagerApi;
  }
}

export {};
