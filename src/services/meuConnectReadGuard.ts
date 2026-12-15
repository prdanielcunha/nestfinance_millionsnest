/**
 * Local lifecycle guard for the future shared Meu Connect host.
 * Not a Hub contract, authorization resolver, balance cache or network client.
 * The caller must derive scope from current canonical access and use the official
 * Hub client. Server-side authorization remains mandatory for every operation.
 */
export type MeuConnectScope = Readonly<{ uid: string; organizationId: string }>;

export type MeuConnectReadTicket = Readonly<{
  signal: AbortSignal;
  isCurrent(): boolean;
}>;

function sameScope(a: MeuConnectScope | null, b: MeuConnectScope | null): boolean {
  return a !== null && b !== null && a.uid === b.uid && a.organizationId === b.organizationId;
}

export function createMeuConnectReadGuard(currentScope: () => MeuConnectScope | null) {
  let revision = 0;
  let active: AbortController | null = null;

  function invalidate(): void {
    revision++;
    active?.abort();
    active = null;
  }

  function begin(): MeuConnectReadTicket | null {
    invalidate();
    const current = currentScope();
    if (!current?.uid || !current.organizationId) return null;
    const scope = { uid: current.uid, organizationId: current.organizationId };
    const generation = revision;
    const controller = new AbortController();
    active = controller;

    return {
      signal: controller.signal,
      isCurrent: () => generation === revision && !controller.signal.aborted &&
        sameScope(scope, currentScope()),
    };
  }

  return { begin, invalidate };
}
