// No unauthenticated listener (docs/protocol.md#authentication): the web listener is reached only through
// `tailscale serve`, so it binds loopback. eslint flags any other new .listen() call for review.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOST } from '../../src/server/transport-ws.ts';

test('the web listener binds loopback only', () => {
  assert.equal(HOST, '127.0.0.1');
});
