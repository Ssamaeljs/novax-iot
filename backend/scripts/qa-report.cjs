// Reproducible evidence; filename deliberately avoids Node's test-* auto-discovery.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const backend = path.resolve(__dirname, '..');
const frontend = path.resolve(backend, '../frontend');
const full = process.argv.includes('--full');
const output = path.join(backend, 'output', 'qa', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(output, { recursive: true });
const excluded = new Set(['webIntegration.test.js', 'projectsIntegration.test.js', 'ingestionIntegration.test.js', 'annexAcceptance.test.js', 'mqttWire.test.js']);
const unit = fs.readdirSync(path.join(backend, 'test')).filter((file) => file.endsWith('.test.js') && !excluded.has(file)).sort();
if (!unit.length) throw new Error('No unit tests found; refusing an empty successful report');
const suites = [
  { name: 'backend-unit', cwd: backend, args: ['--test', ...unit.map((file) => `test/${file}`)], tap: true },
  { name: 'frontend-auxiliary', cwd: frontend, args: ['--test', 'test/theme-contract.test.cjs', 'test/sus-score.test.cjs', 'test/user-messages.test.cjs'], tap: true },
  { name: 'mqtt-tcp-fixture', cwd: backend, args: ['--test', 'test/mqttWire.test.js'], tap: true, optional: true, timeout: 25000, env: { RUN_MQTT_WIRE_TESTS: '1' } },
  { name: 'api-postgresql-annex', cwd: backend, args: ['scripts/run-integration-isolated.js'], optional: true },
  { name: 'angular-browser', cwd: frontend, args: ['node_modules/@angular/cli/bin/ng.js', 'test', '--watch=false', '--browsers=ChromeHeadless'], optional: true },
];
const report = { generated_at: new Date().toISOString(), scope: full ? 'full' : 'unit',
  note: 'PASS applies only to the executed suite, never automatically to all annex cases. MQTT TCP uses a protocol fixture; real Mosquitto requires the Compose smoke. Browser tests use simulated API responses.', suites: [] };
const revision = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: backend, encoding: 'utf8' });
report.commit = revision.status === 0 ? revision.stdout.trim() : null;
const changes = spawnSync('git', ['status', '--porcelain'], { cwd: backend, encoding: 'utf8' });
report.working_tree_dirty = changes.status === 0 ? Boolean(changes.stdout.trim()) : null;
for (const suite of suites) {
  if (suite.optional && !full) { report.suites.push({ name: suite.name, status: 'NOT_RUN' }); continue; }
  console.log(`Running ${suite.name}...`);
  const run = spawnSync(process.execPath, suite.args, { cwd: suite.cwd, encoding: 'utf8', timeout: suite.timeout || 240000,
    maxBuffer: 16 * 1024 * 1024, env: { ...process.env, RUN_DATABASE_TESTS: '0', RUN_MQTT_WIRE_TESTS: '0', ...suite.env } });
  const log = (run.stdout || '') + (run.stderr || '');
  fs.writeFileSync(path.join(output, `${suite.name}.log`), log);
  const number = (key) => Number(log.match(new RegExp(`^# ${key} (\\d+)`, 'm'))?.[1] || 0);
  const valid = run.status === 0 && !run.error && (!suite.tap || (number('tests') > 0 && number('skipped') === 0));
  report.suites.push({ name: suite.name, status: valid ? 'PASS' : 'ERROR_OR_FAILURE', exit_code: run.status,
    ...(suite.tap ? { tests: number('tests'), passed: number('pass'), failed: number('fail'), skipped: number('skipped') } : {}),
    ...(run.error ? { error_code: run.error.code } : {}), log: `${suite.name}.log` });
  console.log(`${suite.name}: ${valid ? 'PASS' : 'ERROR_OR_FAILURE'}`);
}
report.overall = report.suites.some((suite) => suite.status === 'ERROR_OR_FAILURE') ? 'ERROR_OR_FAILURE'
  : report.suites.some((suite) => suite.status === 'NOT_RUN') ? 'PARTIAL' : 'PASS';
fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
const rows = report.suites.map((suite) => `| ${suite.name} | ${suite.status} | ${suite.passed ?? 'See log'} | ${suite.skipped ?? '-'} |`).join('\n');
fs.writeFileSync(path.join(output, 'summary.md'), `# Test execution\n\nGenerated: ${report.generated_at}\n\nOverall: **${report.overall}**\n\n${report.note}\n\n| Suite | Status | Passed | Skipped |\n| --- | --- | --- | --- |\n${rows}\n`);
console.log(`Evidence: ${output}`);
if (report.overall === 'ERROR_OR_FAILURE') process.exitCode = 1;
