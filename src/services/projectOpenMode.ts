import { isWebApp } from "./runtime";

export function supportsDirectProjectFolderOpen(userAgent: string): boolean {
  return !isWebApp && !/Android/i.test(userAgent);
}
