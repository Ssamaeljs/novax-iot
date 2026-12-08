const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');

// Run through test:integration only: an empty disposable database, never NOVAX data.
test('Anexo E: CP-01 a CP-23 y CP-25/CP-26 (API/PostgreSQL; MQTT adapter boundary)', {
  skip: process.env.RUN_DATABASE_TESTS !== '1', timeout: 90000,
}, async (t) => {
  assert.equal(process.env.NODE_ENV, 'test');
  assert.match(process.env.DB_NAME || '', /^novax_qa_single_org_[a-f0-9]{12}$/);
  const app = require('../index');
  const models = require('../src/config/models');
  const { sequelize, Tenant, User, Account, Role, Permission, Session, Device, Sensor, Measurement, IntegrationMessage, IntegrationSource } = models;
  const bcrypt = require('bcrypt');
  const { generateSessionToken } = require('../src/utils/security/apiToken');
  const { handlePacket } = require('../src/modules/module-integration/adapters/mqtt.adapter');
  const { ingest } = require('../src/modules/module-integration/ingestion/ingestion.service');
  const previous = { ...process.env };
  const originalQuery = sequelize.query.bind(sequelize);
  const originalTransaction = sequelize.transaction.bind(sequelize);
  const outer = await originalTransaction();
  sequelize.query = (sql, options = {}) => originalQuery(sql, { ...options, transaction: options.transaction || outer });
  sequelize.transaction = (options, callback) => typeof options === 'function'
    ? originalTransaction({ transaction: outer }, options)
    : originalTransaction({ ...options, transaction: outer }, callback);
  process.env.WEB_ORIGIN = 'http://127.0.0.1:4200';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/v1/api/`;
  let owner, reader;
  async function request(path, { method = 'GET', body, raw, cookie = owner, token } = {}) {
    const response = await fetch(base + path, {
      method, signal: AbortSignal.timeout(10000),
      headers: { Origin: process.env.WEB_ORIGIN, 'X-Novax-CSRF': '1', 'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(raw !== undefined ? { body: raw } : body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, headers: response.headers, body: response.status === 204 ? null : await response.json() };
  }
  async function create(path, body) {
    const result = await request(path, { method: 'POST', body });
    assert.equal(result.status, 201, `${path}: ${result.body?.code}`);
    return result.body.data;
  }
  const envelope = (payload = { hum: 72.4 }) => ({ schema_version: 1, message_id: randomUUID(), observed_at: new Date().toISOString(), payload });
  const mapping = (path = 'hum', scale = 1) => ({ path, sensor_key: 'humidity', metric: 'humidity', unit: '%', data_type: 'NUMBER', scale });
  async function fixture(transport = 'HTTPS', path = 'hum', scale = 1) {
    const device = await create('iot/devices', { name: 'QA annex device', device_type: 'SIMULATOR', protocol: transport });
    const sensor = await create(`iot/devices/${device.external_id}/sensors`, { name: 'Humidity', key: 'humidity', metric: 'humidity', unit: '%', data_type: 'NUMBER' });
    const profile = await create('integrations/profiles', { name: 'QA annex profile', mappings: [mapping(path, scale)] });
    const source = await create('integrations/sources', { name: 'QA annex source', transport, device_external_id: device.external_id, profile_external_id: profile.external_id });
    return { device, sensor, profile, source };
  }
  const send = (f, body = envelope(), token = f.source.token) => request(`ingest/https/${f.source.external_id}`, { method: 'POST', body, token });
  const packet = (f, message, token = f.source.token) => ({ topic: f.source.mqtt_topic, retain: false, payload: Buffer.from(JSON.stringify({ token, message })) });
  const counts = async () => [await Measurement.count(), await IntegrationMessage.count()];
  async function history(f) {
    const result = await request(`iot/measurements?sensor_external_id=${f.sensor.external_id}`);
    assert.equal(result.status, 200);
    return result.body;
  }
  try {
    const tenant = await Tenant.create({ name: 'NOVAX annex QA', slug: `annex-${randomUUID()}`, timezone: 'America/Guayaquil' });
    process.env.NOVAX_TENANT_EXTERNAL_ID = tenant.external_id;
    const password = randomBytes(24).toString('base64url');
    async function identity(username, keys) {
      const user = await User.create({ tenant_id: tenant.id, first_name: 'QA', last_name: 'Annex', id_card: `QA-${username}` });
      const account = await Account.create({ tenant_id: tenant.id, user_id: user.id, username, email: `${username}@example.test`, password_hash: await bcrypt.hash(password, 4) });
      const role = await Role.create({ tenant_id: tenant.id, code: username.toUpperCase(), name: username });
      await role.setPermissions(await Permission.findAll({ where: keys ? { key: keys } : { is_active: true } }));
      await account.setRoles([role]);
      const generated = generateSessionToken();
      await Session.create({ tenant_id: tenant.id, account_id: account.id, token_hash: generated.tokenHash, token_prefix: generated.tokenPrefix, expires_at: new Date(Date.now() + 300000) });
      return `novax_session=${generated.token}`;
    }
    owner = await identity('annex-owner');
    reader = await identity('annex-reader', ['devices.read', 'sensors.read']);

    await t.test('CP-01: valid login, invalid credentials, anonymous and altered cookies', async () => {
      assert.equal((await request('auth/me', { cookie: null })).status, 401);
      assert.equal((await request('auth/web/login', { method: 'POST', cookie: null, body: { identifier: 'annex-owner', password: 'wrong' } })).status, 401);
      const result = await request('auth/web/login', { method: 'POST', cookie: null, body: { identifier: 'annex-owner', password } });
      assert.equal(result.status, 201);
      assert.match(result.headers.get('set-cookie'), /HttpOnly/);
      assert.equal(result.body.data.session.token, undefined);
      assert.equal((await request('auth/me', { cookie: result.headers.get('set-cookie').split(';')[0] })).status, 200);
      assert.equal((await request('auth/me', { cookie: 'novax_session=nvx_session_altered' })).status, 401);
    });
    await t.test('CP-02: logout revokes only the selected session', async () => {
      const login = await request('auth/web/login', { method: 'POST', body: { identifier: 'annex-owner', password } });
      assert.equal(login.status, 201);
      const cookie = login.headers.get('set-cookie').split(';')[0];
      assert.equal((await request('auth/logout', { method: 'POST', cookie })).status, 204);
      assert.equal((await request('auth/me', { cookie })).status, 401);
      assert.equal((await request('auth/me')).status, 200);
    });
    await t.test('CP-03: read allowed, create forbidden, inventory unchanged', async () => {
      const before = await Device.count();
      assert.equal((await request('iot/devices', { cookie: reader })).status, 200);
      assert.equal((await request('iot/devices', { method: 'POST', cookie: reader, body: { name: 'Denied', device_type: 'SIMULATOR', protocol: 'HTTPS' } })).status, 403);
      assert.equal(await Device.count(), before);
    });
    await t.test('CP-04: create both protocols, update and read public UUID; required fields', async () => {
      for (const protocol of ['HTTPS', 'MQTT']) {
        const device = await create('iot/devices', { name: `QA ${protocol}`, device_type: 'ESP32', protocol });
        assert.equal((await request(`iot/devices/${device.external_id}`, { method: 'PATCH', body: { name: 'Updated device' } })).status, 200);
        const read = await request(`iot/devices/${device.external_id}`);
        assert.equal(read.status, 200); assert.equal(read.body.data.name, 'Updated device');
      }
      assert.equal((await request('iot/devices', { method: 'POST', body: {} })).status, 422);
    });
    await t.test('CP-05: disabled device rejects new ingestion and preserves history', async () => {
      const f = await fixture(); assert.equal((await send(f)).status, 201);
      assert.equal((await request(`iot/devices/${f.device.external_id}`, { method: 'DELETE' })).status, 204);
      assert.equal((await send(f)).status, 409);
      assert.equal((await history(f)).pagination.total, 1);
      assert.equal((await Device.findOne({ where: { external_id: f.device.external_id } })).is_active, false);
    });
    await t.test('CP-06: channel metadata, duplicate keys, separate devices and crossed paths', async () => {
      const a = await fixture(), b = await fixture();
      const path = `iot/devices/${a.device.external_id}/sensors`;
      const input = { name: 'Temperature', key: 'temperature', metric: 'temperature', unit: '°C', data_type: 'NUMBER' };
      const sensor = await create(path, input);
      const read = await request(`${path}/${sensor.external_id}`);
      for (const key of ['metric', 'unit', 'data_type']) assert.equal(read.body.data[key], input[key]);
      assert.equal((await request(path, { method: 'POST', body: input })).status, 409);
      await create(`iot/devices/${b.device.external_id}/sensors`, input);
      assert.equal((await request(`iot/devices/${b.device.external_id}/sensors/${sensor.external_id}`, { method: 'PATCH', body: { name: 'Denied edit' } })).status, 404);
    });
    await t.test('CP-07: invalid range and historical schema change rejected; rename preserves value/unit', async () => {
      const f = await fixture(); await send(f);
      const path = `iot/sensors/${f.sensor.external_id}`;
      assert.equal((await request(path, { method: 'PATCH', body: { minimum_value: 90, maximum_value: 10 } })).body.code, 'INVALID_RANGE');
      assert.equal((await request(path, { method: 'PATCH', body: { unit: 'ratio' } })).body.code, 'SENSOR_SCHEMA_IN_USE');
      assert.equal((await request(path, { method: 'PATCH', body: { name: 'Renamed humidity' } })).status, 200);
      const rows = (await history(f)).data;
      assert.equal(rows[0].value, 72.4); assert.equal(rows[0].sensor.unit, '%');
    });
    await t.test('CP-08: date boundaries, quality, order, pagination, empty and invalid date', async () => {
      const f = await fixture(); const start = new Date(Date.now() - 3600000);
      for (const [i, quality] of ['GOOD', 'UNCERTAIN', 'BAD'].entries()) {
        assert.equal((await send(f, { ...envelope(), observed_at: new Date(+start + i * 600000).toISOString(), quality })).status, 201);
      }
      const path = `iot/measurements?sensor_external_id=${f.sensor.external_id}`;
      const range = `&from=${encodeURIComponent(start.toISOString())}&to=${encodeURIComponent(new Date(+start + 600000).toISOString())}`;
      const good = await request(path + range + '&quality=GOOD');
      assert.equal(good.status, 200); assert.equal(good.body.pagination.total, 1); assert.equal(good.body.data[0].quality, 'GOOD');
      const page = await request(path + range + '&page_size=1');
      assert.equal(page.body.pagination.total, 2); assert.equal(page.body.data[0].quality, 'UNCERTAIN');
      assert.equal((await request(path + '&to=2000-01-01T00:00:00Z')).body.pagination.total, 0);
      assert.equal((await request(path + '&from=no-fecha')).status, 422);
    });
    await t.test('CP-09: latest observation preserves zero and distinguishes missing reading; permission', async () => {
      const f = await fixture(); const at = new Date(Date.now() - 1000);
      await send(f, { ...envelope({ hum: 0 }), observed_at: at.toISOString() });
      await send(f, { ...envelope({ hum: 99 }), observed_at: new Date(+at - 60000).toISOString() });
      const empty = await create(`iot/devices/${f.device.external_id}/sensors`, { name: 'No data', key: 'empty', metric: 'test', data_type: 'NUMBER' });
      const path = `iot/sensors?device_external_id=${f.device.external_id}&include_latest=true`;
      const result = await request(path);
      assert.equal(result.body.data.find((s) => s.external_id === f.sensor.external_id).latest_measurement.value, 0);
      assert.equal(result.body.data.find((s) => s.external_id === empty.external_id).latest_measurement, null);
      assert.equal((await request(path, { cookie: reader })).status, 403);
    });
    await t.test('CP-10: immutable profile version, invalid paths and duplicate mapping', async () => {
      const f = await fixture();
      for (const mappings of [[mapping('__proto__.x')], [mapping(), mapping()]]) {
        assert.equal((await request('integrations/profiles', { method: 'POST', body: { name: 'Invalid profile', mappings } })).status, 422);
      }
      const next = await create(`integrations/profiles/${f.profile.external_id}/versions`, { name: 'Profile v2', mappings: [mapping('hum', 2)] });
      assert.equal(next.version, 2); assert.notEqual(next.external_id, f.profile.external_id);
      assert.equal((await request(`integrations/profiles/${f.profile.external_id}`)).body.data.mappings[0].scale, 1);
      assert.equal((await request(`integrations/sources/${f.source.external_id}`)).body.data.profile.version, 1);
    });
    await t.test('CP-11: preview validates without measurements, messages or presence changes', async () => {
      const f = await fixture(), before = await counts();
      const deviceBefore = (await request(`iot/devices/${f.device.external_id}`)).body.data;
      const path = `integrations/profiles/${f.profile.external_id}/preview`;
      const result = await request(path, { method: 'POST', body: { device_external_id: f.device.external_id, message: envelope() } });
      assert.equal(result.status, 200); assert.equal(result.body.data.readings[0].value, 72.4);
      assert.equal((await request(path, { method: 'POST', body: { device_external_id: f.device.external_id, message: envelope({}) } })).status, 422);
      assert.deepEqual(await counts(), before);
      const after = (await request(`iot/devices/${f.device.external_id}`)).body.data;
      assert.equal(after.status, deviceBefore.status); assert.equal(after.last_seen_at, deviceBefore.last_seen_at);
    });
    await t.test('CP-12: source associations, secret redaction, transport and immutable profile', async () => {
      const f = await fixture(); const path = `integrations/sources/${f.source.external_id}`;
      const read = (await request(path)).body.data;
      assert.equal(read.token, undefined); assert.equal(read.token_hash, undefined);
      assert.equal(read.device.external_id, f.device.external_id); assert.equal(read.profile.external_id, f.profile.external_id);
      assert.equal((await request('integrations/sources', { method: 'POST', body: { name: 'Mismatch', transport: 'MQTT', device_external_id: f.device.external_id, profile_external_id: f.profile.external_id } })).status, 422);
      assert.equal((await request(path, { method: 'PATCH', body: { name: 'New source name', heartbeat_timeout_seconds: 60 } })).status, 200);
      assert.equal((await request(path, { method: 'PATCH', body: { profile_external_id: randomUUID() } })).body.code, 'UNKNOWN_FIELDS');
    });
    await t.test('CP-13: HTTP acceptance linked to the persisted message and measurement', async () => {
      const f = await fixture(), message = envelope(); const result = await send(f, message);
      assert.equal(result.status, 201);
      const saved = await IntegrationMessage.findOne({ where: { message_id: message.message_id } });
      assert.equal(saved.external_id, result.body.data.external_id);
      assert.equal(await Measurement.count({ where: { integration_message_id: saved.id } }), 1);
      assert.equal((await history(f)).data[0].value, 72.4);
    });
    await t.test('CP-14: absent and incorrect HTTP credentials cannot write', async () => {
      const f = await fixture(), before = await counts();
      for (const token of [null, `nvx_ingest_${randomBytes(32).toString('base64url')}`]) assert.equal((await send(f, envelope(), token)).status, 401);
      assert.deepEqual(await counts(), before);
    });
    await t.test('CP-15: malformed JSON, missing message_id and wrong type reject without writes', async () => {
      const f = await fixture(), before = await counts();
      const path = `ingest/https/${f.source.external_id}`;
      assert.equal((await request(path, { method: 'POST', token: f.source.token, raw: '{"payload":' })).status, 400);
      const incomplete = envelope(); delete incomplete.message_id;
      assert.equal((await send(f, incomplete)).status, 422);
      assert.equal((await send(f, envelope({ hum: '72.4' }))).body.code, 'MEASUREMENT_TYPE_MISMATCH');
      assert.deepEqual(await counts(), before);
    });
    await t.test('CP-16: MQTT adapter invokes real ingestion and persists (broker tested separately)', async () => {
      const f = await fixture('MQTT'), message = envelope();
      const result = await handlePacket(packet(f, message), ingest);
      const saved = await IntegrationMessage.findOne({ where: { message_id: message.message_id } });
      assert.equal(saved.external_id, result.external_id); assert.equal(result.reading_count, 1);
      assert.equal(await Measurement.count({ where: { integration_message_id: saved.id } }), 1);
      assert.equal((await history(f)).data[0].value, 72.4);
    });
    await t.test('CP-17: unknown MQTT source and crossed credential cannot write', async () => {
      const f = await fixture('MQTT'), before = await counts();
      const unknown = packet(f, envelope()); unknown.topic = `novax/v1/sources/${randomUUID()}/telemetry`;
      await assert.rejects(handlePacket(unknown, ingest), { code: 'INVALID_SOURCE_CREDENTIAL' });
      await assert.rejects(handlePacket(packet(f, envelope(), `nvx_ingest_${randomBytes(32).toString('base64url')}`), ingest), { code: 'INVALID_SOURCE_CREDENTIAL' });
      assert.deepEqual(await counts(), before);
    });
    await t.test('CP-18: heterogeneous HTTP/MQTT profiles yield equivalent stored values and units', async () => {
      const http = await fixture(), mqtt = await fixture('MQTT', 'env.rh', 100);
      assert.equal((await send(http)).status, 201);
      await handlePacket(packet(mqtt, envelope({ env: { rh: 0.724 } })), ingest);
      const a = (await history(http)).data[0], b = (await history(mqtt)).data[0];
      assert.ok(Math.abs(a.value - b.value) < 1e-9);
      assert.equal(a.sensor.unit, '%'); assert.equal(b.sensor.unit, '%');
      assert.equal(a.sensor.metric, b.sensor.metric);
    });
    await t.test('RNF-06: a third configurable JSON format preserves six common components and existing sources', async () => {
      const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
      const files = ['src/modules/module-integration/adapters/https.routes.js', 'src/modules/module-integration/adapters/mqtt.adapter.js', 'src/modules/module-integration/ingestion/ingestion.service.js', 'src/modules/module-integration/normalization/contract.js', 'src/modules/module-iot/measurements/measurements.service.js', 'src/modules/module-integration/ingestion/messages.service.js'];
      const hashes = () => Object.fromEntries(files.map((file) => [file, crypto.createHash('sha256').update(fs.readFileSync(path.resolve(__dirname, '..', file))).digest('hex')]));
      const before = hashes();
      const http = await fixture(), mqtt = await fixture('MQTT', 'env.rh', 100);
      const initialHttp = await send(http, envelope({ hum: 72.4 }));
      const initialMqtt = await handlePacket(packet(mqtt, envelope({ env: { rh: 0.724 } })), ingest);
      assert.equal(initialHttp.status, 201); assert.equal(initialMqtt.duplicate, false);
      const added = await fixture('HTTPS', 'climate.rh', 100);
      const addedMessage = envelope({ climate: { rh: 0.724 } });
      const addedResult = await send(added, addedMessage);
      assert.equal(addedResult.status, 201);
      assert.equal((await send(http, envelope({ hum: 72.4 }))).status, 201);
      assert.equal((await handlePacket(packet(mqtt, envelope({ env: { rh: 0.724 } })), ingest)).duplicate, false);
      const results = [];
      for (const [label, source, expectedCount] of [['HTTP existing', http, 2], ['MQTT existing adapter', mqtt, 2], ['HTTP added format', added, 1]]) {
        const readings = await history(source);
        assert.equal(readings.pagination.total, expectedCount);
        for (const row of readings.data) { assert.ok(Math.abs(row.value - 72.4) < 1e-9); assert.equal(row.sensor.unit, '%'); assert.equal(row.sensor.metric, 'humidity'); }
        results.push({ source: label, count: readings.pagination.total, readings: readings.data.map((row) => ({ external_id: row.external_id, value: row.value, unit: row.sensor.unit, metric: row.sensor.metric })) });
      }
      const after = hashes(); assert.deepEqual(after, before);
      if (process.env.NOVAX_EVIDENCE_DIR) {
        fs.mkdirSync(process.env.NOVAX_EVIDENCE_DIR, { recursive: true });
        fs.writeFileSync(path.join(process.env.NOVAX_EVIDENCE_DIR, 'format-experiment.json'), JSON.stringify({ generated_at: new Date().toISOString(), scope: 'Extensibility of supported JSON formats, not new protocols; MQTT adapter boundary with real PostgreSQL.', before, after, profile: { external_id: added.profile.external_id, mappings: added.profile.mappings }, input: addedMessage, output: addedResult.body.data, regression: results, status: 'PASS' }, null, 2));
      }
    });
    await t.test('CP-19: duplicate content persists once; conflicting content returns 409', async () => {
      const f = await fixture(), message = envelope(), before = await counts();
      const first = await send(f, message), repeat = await send(f, message);
      assert.equal(first.status, 201); assert.equal(repeat.status, 200); assert.equal(repeat.body.data.duplicate, true);
      assert.equal(repeat.body.data.external_id, first.body.data.external_id);
      assert.equal((await send(f, { ...message, payload: { hum: 1 } })).status, 409);
      assert.deepEqual(await counts(), before.map((n) => n + 1));
    });
    await t.test('CP-20: injected second-write failure rolls back first reading, message and presence', async () => {
      const f = await fixture();
      await create(`iot/devices/${f.device.external_id}/sensors`, { name: 'Temperature', key: 'temperature', metric: 'temperature', unit: '°C', data_type: 'NUMBER' });
      const profile = await create('integrations/profiles', { name: 'Two readings', mappings: [mapping(), { ...mapping('temp'), sensor_key: 'temperature', metric: 'temperature', unit: '°C' }] });
      const source = await create('integrations/sources', { name: 'Atomic source', transport: 'HTTPS', device_external_id: f.device.external_id, profile_external_id: profile.external_id });
      const before = await counts(); let attempts = 0;
      Measurement.addHook('beforeCreate', 'annex-second-write-failure', async (_row, options) => {
        if (++attempts === 2) {
          assert.equal(await Measurement.count({ transaction: options.transaction }), before[0] + 1, 'The first reading must have been written inside the transaction');
          throw new Error('QA_INJECTED_SECOND_WRITE_FAILURE');
        }
      });
      try {
        const result = await send({ ...f, source }, envelope({ hum: 72.4, temp: 23.5 }));
        assert.equal(result.status, 500); assert.equal(attempts, 2);
      } finally { Measurement.removeHook('beforeCreate', 'annex-second-write-failure'); }
      assert.deepEqual(await counts(), before);
      const device = await Device.findOne({ where: { external_id: f.device.external_id } });
      assert.equal(device.last_seen_at, null); assert.equal(device.status, 'OFFLINE');
      assert.equal((await IntegrationSource.findOne({ where: { external_id: source.external_id } })).last_received_at, null);
      assert.equal((await send({ ...f, source }, envelope({ hum: 72.4, temp: 23.5 }))).status, 201);
    });
    await t.test('CP-21: create/edit project, open board and read back changes', async () => {
      const project = await create('projects', { title: 'Annex project', description: 'Initial' });
      assert.equal((await request(`projects/${project.external_id}`, { method: 'PATCH', body: { description: 'Updated' } })).status, 200);
      const board = await request(`projects/${project.external_id}/board`);
      assert.equal(board.status, 200); assert.deepEqual(board.body.data.widgets, []);
      assert.equal((await request(`projects/${project.external_id}`)).body.data.description, 'Updated');
    });
    await t.test('CP-22: widget save/reload preserves configuration and sensor association', async () => {
      const f = await fixture(), project = await create('projects', { title: 'Widget project' });
      const path = `projects/${project.external_id}/board`;
      const widget = { title: 'Humidity', type: 'GAUGE', layout: { x: 0, y: 0, width: 4, height: 5, locked: false }, sensor_external_ids: [f.sensor.external_id], settings: { min: 0, max: 100 } };
      const saved = await request(path, { method: 'PUT', body: { version: 0, widgets: [widget] } });
      assert.equal(saved.status, 200);
      const loaded = await request(path);
      assert.equal(loaded.status, 200); assert.deepEqual(loaded.body.data.widgets, saved.body.data.widgets);
      assert.equal(loaded.body.data.widgets[0].sensors[0].external_id, f.sensor.external_id);
    });
    await t.test('CP-23: audit filters UPDATE/INGEST, details and denied reader', async () => {
      const f = await fixture(); await send(f);
      await request(`iot/devices/${f.device.external_id}`, { method: 'PATCH', body: { name: 'Audited update' } });
      for (const action of ['UPDATE', 'INGEST']) {
        const resource = action === 'UPDATE' ? f.device.external_id : undefined;
        const result = await request(`audit/logs?action=${action}&outcome=SUCCESS${resource ? `&resource_external_id=${resource}` : ''}`);
        assert.equal(result.status, 200); assert.ok(result.body.data.length > 0);
        const event = result.body.data[0];
        assert.equal(event.action, action); assert.ok(event.created_at); assert.ok(event.resource);
        assert.equal((await request(`audit/logs/${event.external_id}`)).status, 200);
      }
      assert.equal((await request('audit/logs', { cookie: reader })).status, 403);
    });
    await t.test('CP-25: administer accounts, custom roles and effective permission changes', async () => {
      const user = await create('core/users', { first_name: 'Prueba', last_name: 'Permisos', id_card: 'QA-RF13-25' });
      const account = await create('core/accounts', { user_external_id: user.external_id, username: 'rf13-managed', email: 'rf13-managed@example.test', password });
      const role = await create('iam/roles', { name: 'Consulta RF13' });
      const permissionPath = `iam/roles/${role.external_id}/permissions`;
      const assign = await request(permissionPath, { method: 'PUT', body: { permission_keys: ['devices.read'] } });
      assert.equal(assign.status, 200);
      assert.equal((await request(`core/accounts/${account.external_id}/roles`, { method: 'POST', body: { role_external_ids: [role.external_id] } })).status, 200);
      const login = await request('auth/web/login', { method: 'POST', cookie: null, body: { identifier: 'rf13-managed', password } });
      assert.equal(login.status, 201);
      const managedCookie = login.headers.get('set-cookie').split(';')[0];
      assert.equal((await request('iot/devices', { cookie: managedCookie })).status, 200);
      const input = { name: 'RF13 permission check', device_type: 'SIMULATOR', protocol: 'HTTPS' };
      const beforeDenied = await Device.count();
      assert.equal((await request('iot/devices', { method: 'POST', cookie: managedCookie, body: input })).status, 403);
      assert.equal(await Device.count(), beforeDenied);
      assert.equal((await request(permissionPath, { method: 'PUT', body: { permission_keys: ['devices.read', 'devices.manage'] } })).status, 200);
      const allowed = await request('iot/devices', { method: 'POST', cookie: managedCookie, body: input });
      assert.equal(allowed.status, 201);
      assert.equal(await Device.count(), beforeDenied + 1);
      assert.equal((await request(permissionPath, { method: 'PUT', body: { permission_keys: ['devices.read'] } })).status, 200);
      assert.equal((await request('iot/devices', { method: 'POST', cookie: managedCookie, body: input })).status, 403);
      assert.equal(await Device.count(), beforeDenied + 1);
      assert.equal((await request('iot/devices', { cookie: managedCookie })).status, 200);
      assert.equal((await request(`iam/roles/${role.external_id}`, { method: 'PATCH', body: { name: 'Consulta RF13 actualizada' } })).status, 200);
      assert.equal((await request(`iam/roles/${role.external_id}`)).body.data.name, 'Consulta RF13 actualizada');
      assert.equal((await request(`core/accounts/${account.external_id}`, { method: 'PATCH', body: { email: 'rf13-updated@example.test' } })).status, 200);
      assert.equal((await request(`core/accounts/${account.external_id}`)).body.data.email, 'rf13-updated@example.test');
      assert.equal((await request(`core/accounts/${account.external_id}`, { method: 'PATCH', body: { is_active: false } })).status, 200);
      assert.equal((await request('auth/me', { cookie: managedCookie })).status, 401);
      assert.equal((await request(`core/accounts/${account.external_id}`)).body.data.is_active, false);
    });
    await t.test('CP-26: protected owner role rejects edits, deletion and permission replacement without changes', async () => {
      const role = await Role.create({ tenant_id: tenant.id, code: 'TENANT_OWNER', name: 'Propietario RF13', is_system: true });
      await role.setPermissions(await Permission.findAll({ where: { key: ['devices.read', 'roles.manage'] } }));
      const path = `iam/roles/${role.external_id}`;
      const snapshot = (data) => ({ external_id: data.external_id, code: data.code, name: data.name, is_active: data.is_active, is_system: data.is_system, permissions: data.permissions.map((p) => p.key).sort() });
      const initial = await request(path);
      assert.equal(initial.status, 200);
      const before = snapshot(initial.body.data);
      for (const [url, method, body] of [
        [path, 'PATCH', { name: 'No debe cambiar' }],
        [path, 'DELETE', undefined],
        [`${path}/permissions`, 'PUT', { permission_keys: [] }],
      ]) {
        const response = await request(url, { method, body });
        assert.equal(response.status, 409);
        assert.equal(response.body.code, 'SYSTEM_ROLE_IMMUTABLE');
        const after = await request(path);
        assert.equal(after.status, 200);
        assert.deepEqual(snapshot(after.body.data), before);
      }
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    sequelize.query = originalQuery; sequelize.transaction = originalTransaction;
    await outer.rollback(); await sequelize.close();
    for (const key of ['NOVAX_TENANT_EXTERNAL_ID', 'WEB_ORIGIN']) {
      if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
    }
  }
});
