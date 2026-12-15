import assert from 'node:assert/strict';
import { createMeuConnectReadGuard, type MeuConnectScope } from '../src/services/meuConnectReadGuard';

let scope: MeuConnectScope | null = null;
const guard = createMeuConnectReadGuard(() => scope);
assert.equal(guard.begin(), null, 'no authorized context means no request');

scope = { uid: 'synthetic-user-a', organizationId: 'synthetic-org-a' };
const first = guard.begin()!;
assert.equal(first.isCurrent(), true);
const second = guard.begin()!;
assert.equal(first.signal.aborted, true);
assert.equal(first.isCurrent(), false, 'older response must not replace refresh');
assert.equal(second.isCurrent(), true);

scope = { uid: 'synthetic-user-a', organizationId: 'synthetic-org-b' };
assert.equal(second.isCurrent(), false, 'tenant switch rejects old data before cleanup');
guard.invalidate();
assert.equal(second.signal.aborted, true);
scope = { uid: 'synthetic-user-a', organizationId: 'synthetic-org-a' };
assert.equal(second.isCurrent(), false, 'returning to previous tenant cannot revive invalidated request');

const third = guard.begin()!;
scope = { uid: 'synthetic-user-b', organizationId: 'synthetic-org-a' };
assert.equal(third.isCurrent(), false, 'account switch rejects old response');
guard.invalidate();
const fourth = guard.begin()!;
scope = null;
assert.equal(fourth.isCurrent(), false, 'logout rejects old data');
guard.invalidate();
assert.equal(fourth.signal.aborted, true);
assert.equal(guard.begin(), null);

scope = { uid: 'synthetic-user-b', organizationId: 'synthetic-org-a' };
const fifth = guard.begin()!;
guard.invalidate();
assert.equal(fifth.isCurrent(), false, 'unmount / dismissal invalidates in-flight work');
assert.equal(fifth.signal.aborted, true);
console.log('Meu Connect read lifecycle guard: OK');
