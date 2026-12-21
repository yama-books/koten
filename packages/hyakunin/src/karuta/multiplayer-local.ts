/** Only an explicit loopback build and a loopback document may open the invitation client. */
export function localBattleEndpoint(enabled: string | undefined, endpoint: string | undefined, page: URL): string | null {
  if (enabled !== '1' || page.protocol !== 'http:' || page.hostname !== '127.0.0.1' || !endpoint) return null;
  try {
    const url = new URL(endpoint);
    return url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.pathname === '/' &&
      !url.search && !url.hash && !url.username && !url.password ? url.origin : null;
  } catch { return null; }
}

/**
 * The private build is served by the battle Worker itself, so the API is same-origin. A build for
 * another HTTPS site (the public Pages site) names the Worker's HTTPS origin instead.
 */
export function privateBattleEndpoint(enabled: string | undefined, page: URL, endpoint?: string): string | null {
  if (enabled !== 'private' || page.protocol !== 'https:' || page.username || page.password) return null;
  if (!endpoint) return page.origin;
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && url.pathname === '/' && !url.search && !url.hash &&
      !url.username && !url.password ? url.origin : null;
  } catch { return null; }
}

export function takeBattleInvite(): string {
  const match = /^#karuta-invite=([0-9a-f]{64})$/.exec(location.hash);
  if (!match) return '';
  history.replaceState(history.state, '', location.pathname + location.search);
  return match[1];
}
