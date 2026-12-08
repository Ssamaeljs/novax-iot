const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(relative) {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/app', relative), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const context = { exports: {} };
  vm.runInNewContext(outputText, context);
  return context.exports;
}
const { userMessage, apiErrorMessage } = load('core/api/user-messages.ts');
const { enumLabel } = load('shared/ui/enum-label.ts');

test('Spanish guidance for source credentials and unsupported fields never displays raw codes', () => {
  const invalid = apiErrorMessage({ code: 'INVALID_SOURCE_CREDENTIAL', error: 'INVALID_SOURCE_CREDENTIAL' }, 401);
  assert.match(invalid, /credencial/); assert.doesNotMatch(invalid, /INVALID_SOURCE_CREDENTIAL/);
  const fields = apiErrorMessage({ code: 'UNKNOWN_FIELDS', details: ['profile_external_id', 'password_hash'] }, 422);
  assert.match(fields, /Modelo de datos/); assert.doesNotMatch(fields, /UNKNOWN_FIELDS|profile_external_id|password_hash/);
});
test('Validation shows Spanish field names and preserves useful Spanish explanations', () => {
  const text = apiErrorMessage({ code: 'VALIDATION_ERROR', details: [{ field: 'observed_at', message: 'La fecha debe ser válida.' }] }, 422);
  assert.match(text, /Fecha de medición: La fecha debe ser válida/);
  assert.equal(userMessage(undefined, 'Introduce una fecha anterior al cierre.'), 'Introduce una fecha anterior al cierre.');
});
test('Server exceptions, unexpected bodies and unknown codes have safe messages', () => {
  const text = apiErrorMessage({ error: 'Internal Server Error: private-query', details: [{ field: 'password', message: 'private-secret' }] }, 500);
  assert.match(text, /servidor/); assert.doesNotMatch(text, /private|Internal Server Error/);
  assert.doesNotMatch(apiErrorMessage({ code: 'UNKNOWN_NEW_CODE', error: 'UNKNOWN_NEW_CODE' }, 400), /UNKNOWN_NEW_CODE/);
  assert.doesNotThrow(() => apiErrorMessage('<html>bad gateway</html>', 502));
  assert.match(apiErrorMessage(null, 0), /conexión/);
});
test('Technical errors inside plain Error messages are not shown verbatim', () => {
  assert.doesNotMatch(userMessage(undefined, 'Error: INVALID_SOURCE_CREDENTIAL'), /INVALID_SOURCE_CREDENTIAL/);
  assert.doesNotMatch(userMessage(undefined, 'fetch failed'), /fetch failed/);
});
test('Acceptance, duplicate and rejection statuses have Spanish labels', () => {
  assert.equal(enumLabel('ACCEPTED'), 'Medición recibida y guardada');
  assert.match(enumLabel('DUPLICATE'), /no se duplicaron/);
  assert.equal(enumLabel('REJECTED'), 'Mensaje rechazado');
  assert.equal(enumLabel('MQTT'), 'MQTT');
});
