const workspacePath = /^\/(dashboard|orders|returns|settlements|products|imports|settings|reset-password)(?:[/?#]|$)/;

export function safeCallbackPath(candidate: string, origin: string): string {
  if (!candidate.startsWith("/") || candidate.startsWith("//") || candidate.includes("\\") || !workspacePath.test(candidate)) {
    return "/dashboard";
  }
  const resolved = new URL(candidate, origin);
  if (resolved.origin !== origin) return "/dashboard";
  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}
