export function supportsDirectProjectFolderOpen(userAgent: string, webApp = false): boolean {
  return !webApp && !/Android/i.test(userAgent);
}
