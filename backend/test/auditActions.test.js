const test = require('node:test');
const assert = require('node:assert/strict');
const { AuditLog } = require('../src/config/models');
const service = require('../src/modules/module-audit/auditLogs/auditLogs.service');

test('CP-23: INGEST is a valid audit filter and returns the recorded source event', async (t) => {
  const event = { external_id: '00000000-0000-4000-8000-000000000001', action: 'INGEST', resource: 'integration_messages' };
  const find = t.mock.method(AuditLog, 'findAndCountAll', async ({ where }) => {
    assert.equal(where.action, 'INGEST');
    assert.equal(where.tenant_id, 7);
    return { count: 1, rows: [{ toJSON: () => ({ ...event }) }] };
  });
  t.mock.method(AuditLog, 'create', async () => ({}));
  const result = await service.list({ action: 'INGEST' }, { auth: { tenantId: 7 } });
  assert.equal(find.mock.callCount(), 1);
  assert.deepEqual(result.data, [event]);
});
