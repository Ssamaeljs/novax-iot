const test = require('node:test');
const assert = require('node:assert/strict');
const handleError = require('../src/utils/handleError/handleError');
const AppError = require('../src/utils/handleError/AppError');
const { userMessage } = require('../src/utils/handleError/userMessages');

test('HTTP errors keep status and machine code while explaining the problem in Spanish', () => {
  const res = { status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } };
  handleError(new AppError('INVALID_SOURCE_CREDENTIAL', 401, 'INVALID_SOURCE_CREDENTIAL'), res);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, 'INVALID_SOURCE_CREDENTIAL');
  assert.match(res.body.error, /credencial/);
  assert.notEqual(res.body.error, res.body.code);
  handleError(new AppError('UNKNOWN_FIELDS', 422, 'UNKNOWN_FIELDS', ['profile_external_id']), res);
  assert.match(res.body.error, /campos no admitidos/);
  assert.deepEqual(res.body.details, ['profile_external_id']);
});
test('Unexpected server errors have a Spanish explanation without private exception details', (t) => {
  t.mock.method(console, 'error', () => {});
  const res = { status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } };
  handleError(new Error('private-sql-values'), res);
  assert.equal(res.statusCode, 500); assert.equal(res.body.code, 'INTERNAL_ERROR');
  assert.match(res.body.error, /servidor/); assert.doesNotMatch(JSON.stringify(res.body), /private-sql-values|Internal Server Error/);
  assert.match(userMessage('ACCEPTED'), /guardada/);
  assert.match(userMessage('DUPLICATE'), /No se duplicaron/);
});
