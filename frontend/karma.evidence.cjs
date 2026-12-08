const { mkdirSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

function EvidenceReporter() {
  const tests = [];
  const browsers = new Set();
  this.onSpecComplete = (browser, result) => {
    browsers.add(browser.name);
    tests.push({ name: [...result.suite, result.description].join(' > '), status: result.skipped ? 'SKIP' : result.success ? 'PASS' : 'FAIL', duration_ms: result.time, errors: result.log || [] });
  };
  this.onRunComplete = (_browsers, result) => {
    const directory = resolve(process.env.NOVAX_EVIDENCE_DIR || resolve(__dirname, '../output/nonfunctional-verification'));
    mkdirSync(directory, { recursive: true });
    writeFileSync(resolve(directory, 'browser-results.json'), JSON.stringify({ generated_at: new Date().toISOString(), browsers: [...browsers], status: result.error || result.failed || !tests.length ? 'FAIL' : 'PASS', passed: tests.filter(t => t.status === 'PASS').length, failed: tests.filter(t => t.status === 'FAIL').length, skipped: tests.filter(t => t.status === 'SKIP').length, scope: 'Real browser rendering and interaction with Angular components; API responses simulated. Separate PostgreSQL integration run required for server persistence.', tests }, null, 2));
  };
}
EvidenceReporter.$inject = [];

module.exports = config => config.set({
  basePath: '',
  frameworks: ['jasmine', '@angular-devkit/build-angular'],
  plugins: [require('karma-jasmine'), require('karma-chrome-launcher'), require('@angular-devkit/build-angular/plugins/karma'), { 'reporter:novax-evidence': ['type', EvidenceReporter] }],
  reporters: ['dots', 'novax-evidence'],
  browsers: ['ChromeHeadless'],
  singleRun: true,
  client: { clearContext: true },
});
