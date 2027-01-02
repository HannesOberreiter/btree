import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import net from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const labScript = fileURLToPath(
  new URL('../../../scripts/lab.sh', import.meta.url)
);
const proxyScript = fileURLToPath(
  new URL('../../../scripts/lab-proxy.mjs', import.meta.url)
);

function cleanEnv() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (
      key.startsWith('LAB_') ||
      [
        'DOCKER_EXIT',
        'DOCKER_ENV_LOG',
        'DOCKER_LOG',
        'TEST_DB_PORT',
        'TEST_REDIS_PORT'
      ].includes(key)
    ) {
      delete env[key];
    }
  }
  return env;
}

function dockerCalls(log) {
  if (!existsSync(log)) {
    return [];
  }
  const contents = readFileSync(log, 'utf8').trim();
  return contents ? contents.split('\n').map(line => JSON.parse(line)) : [];
}

function labFixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'btree-lab-test-'));
  const log = join(directory, 'docker.jsonl');
  const envLog = join(directory, 'docker-env.jsonl');
  const docker = join(directory, 'docker');
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const fakeDocker = [
    '#!/usr/bin/env node',
    "const { appendFileSync } = require('node:fs');",
    'appendFileSync(process.env.DOCKER_LOG, JSON.stringify(process.argv.slice(2)) + String.fromCharCode(10));',
    'if (process.env.DOCKER_ENV_LOG) appendFileSync(process.env.DOCKER_ENV_LOG, JSON.stringify({ AUTHORIZED: process.env.AUTHORIZED, FRONTEND: process.env.FRONTEND, URL: process.env.URL }) + String.fromCharCode(10));',
    "process.exit(Number(process.env.DOCKER_EXIT ?? '99'));",
    ''
  ].join('\n');
  writeFileSync(docker, fakeDocker, { mode: 0o755 });
  return {
    directory,
    log,
    envLog,
    env: {
      ...cleanEnv(),
      DOCKER_EXIT: '99',
      DOCKER_ENV_LOG: envLog,
      DOCKER_LOG: log,
      TMPDIR: directory,
      PATH: directory + delimiter + process.env.PATH
    },
    calls: () => dockerCalls(log)
  };
}

const invalidLabCases = [
  {
    name: 'an IPv4 octet above 255',
    env: { LAB_HOST: '256.1.1.1' },
    error: /canonical numeric IPv4 address/
  },
  {
    name: 'a non-canonical IPv4 octet',
    env: { LAB_HOST: '010.0.0.1' },
    error: /canonical numeric IPv4 address/
  },
  {
    name: 'a loopback proxy address',
    env: { LAB_HOST: '127.0.0.2' },
    error: /non-loopback unicast IPv4 address/
  },
  {
    name: 'a multicast address',
    env: { LAB_HOST: '224.0.0.1' },
    error: /non-loopback unicast IPv4 address/
  },
  {
    name: 'a foreign Compose project',
    env: { LAB_COMPOSE_PROJECT: 'btree-test' },
    error: /fixed to btree-app-lab/
  },
  {
    name: 'duplicate ports',
    env: { LAB_WEB_PORT: '8102' },
    error: /LAB_API_PORT duplicates port 8102/
  },
  {
    name: 'leading-zero ports as decimal values',
    env: { LAB_WEB_PORT: '080', LAB_API_PORT: '80' },
    error: /LAB_API_PORT duplicates port 80/
  },
  {
    name: 'a port above 65535',
    env: { LAB_WEB_PORT: '65536' },
    error: /outside 1\.\.65535/
  },
  {
    name: 'port zero with leading zeroes',
    env: { LAB_WEB_PORT: '00000' },
    error: /outside 1\.\.65535/
  }
];

for (const { name, env, error } of invalidLabCases) {
  void test('lab rejects ' + name + ' before calling docker', t => {
    const fixture = labFixture(t);
    const result = spawnSync(labScript, [], {
      cwd: fixture.directory,
      env: { ...fixture.env, ...env },
      encoding: 'utf8',
      timeout: 5000
    });
    assert.ifError(result.error);
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stderr, error);
    assert.equal(
      fixture.calls().length,
      0,
      'docker must not be called for invalid input'
    );
    assert.equal(
      readdirSync(fixture.directory).some(name =>
        name.startsWith('btree-lab.')
      ),
      false,
      'invalid input must not leave a temporary log directory'
    );
  });
}

const defaultPortCases = [
  {
    name: 'web',
    env: { LAB_WEB_PORT: '80' },
    expected: {
      AUTHORIZED: 'http://127.0.0.1',
      FRONTEND: 'http://127.0.0.1',
      URL: 'http://127.0.0.1:8102'
    }
  },
  {
    name: 'API',
    env: { LAB_API_PORT: '80' },
    expected: {
      AUTHORIZED: 'http://127.0.0.1:9000',
      FRONTEND: 'http://127.0.0.1:9000',
      URL: 'http://127.0.0.1'
    }
  }
];

for (const { name, env, expected } of defaultPortCases) {
  void test('lab omits the default HTTP port from ' + name + ' URLs', t => {
    const fixture = labFixture(t);
    const result = spawnSync(labScript, [], {
      cwd: fixture.directory,
      env: { ...fixture.env, ...env },
      encoding: 'utf8',
      timeout: 5000
    });
    assert.ifError(result.error);
    assert.equal(result.status, 99, result.stdout + result.stderr);
    const contents = readFileSync(fixture.envLog, 'utf8').trim();
    const recorded = JSON.parse(contents.split('\n')[0]);
    assert.deepEqual(recorded, expected);
  });
}

void test('lab pins the reset project and accepts a relative log directory', t => {
  const fixture = labFixture(t);
  const result = spawnSync(labScript, [], {
    cwd: fixture.directory,
    env: { ...fixture.env, LAB_LOG_DIR: 'logs' },
    encoding: 'utf8',
    timeout: 5000
  });
  assert.ifError(result.error);
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  const calls = fixture.calls();
  assert.ok(calls.length > 0, 'the fake docker should be reached');
  assert.deepEqual(calls[0], [
    'compose',
    '-p',
    'btree-app-lab',
    '-f',
    join(root, 'infra/test/compose.yml'),
    'down',
    '--volumes'
  ]);
  assert.equal(
    calls.some(call => call.includes('up')),
    false
  );
  assert.equal(existsSync(join(fixture.directory, 'logs')), true);
});

void test('lab resets before rejecting a foreign listener', async t => {
  const fixture = labFixture(t);
  const listener = net.createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  t.after(() => new Promise(resolve => listener.close(resolve)));
  const port = listener.address().port;
  const result = spawnSync(labScript, [], {
    cwd: fixture.directory,
    env: {
      ...fixture.env,
      DOCKER_EXIT: '0',
      LAB_WEB_PORT: String(port)
    },
    encoding: 'utf8',
    timeout: 5000
  });
  assert.ifError(result.error);
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /already in use after resetting btree-app-lab/);
  const calls = fixture.calls();
  assert.equal(calls.length, 2, 'startup reset and EXIT cleanup both run');
  assert.ok(
    calls.every(
      call =>
        call.includes('down') &&
        call.includes('--volumes') &&
        call.includes('btree-app-lab')
    )
  );
  assert.equal(
    calls.some(call => call.includes('up')),
    false
  );
});

const invalidProxyCases = [
  {
    name: 'loopback',
    env: { LAB_HOST: '127.0.0.1', LAB_API_PORT: '18102' },
    error: /non-loopback unicast IPv4 address/
  },
  {
    name: 'multicast',
    env: { LAB_HOST: '224.0.0.1', LAB_API_PORT: '18102' },
    error: /non-loopback unicast IPv4 address/
  },
  {
    name: 'an invalid address',
    env: { LAB_HOST: '999.1.1.1', LAB_API_PORT: '18102' },
    error: /numeric IPv4 address/
  },
  {
    name: 'an invalid port',
    env: { LAB_HOST: '192.0.2.76', LAB_API_PORT: '0' },
    error: /integer between 1 and 65535/
  }
];

for (const { name, env, error } of invalidProxyCases) {
  void test('proxy rejects ' + name, () => {
    const result = spawnSync(process.execPath, [proxyScript], {
      env: { ...cleanEnv(), ...env },
      encoding: 'utf8',
      timeout: 5000
    });
    assert.ifError(result.error);
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stderr, error);
  });
}

void test('proxy forwards only to the local upstream', async t => {
  const address = Object.values(networkInterfaces())
    .flat()
    .find(details => details?.family === 'IPv4' && !details.internal)?.address;
  if (!address) {
    t.skip('no non-loopback IPv4 address is available');
    return;
  }

  const upstream = net.createServer(socket => socket.end('lab-ok'));
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  const port = upstream.address().port;
  const proxy = spawn(process.execPath, [proxyScript], {
    env: {
      ...cleanEnv(),
      LAB_HOST: address,
      LAB_API_PORT: String(port),
      NODE_OPTIONS: '--dns-result-order=ipv4first'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let proxyErrors = '';
  proxy.stderr.on('data', chunk => (proxyErrors += chunk));
  t.after(async () => {
    if (proxy.exitCode === null) {
      const exited = once(proxy, 'exit');
      proxy.kill('SIGTERM');
      await exited;
    }
    await new Promise(resolve => upstream.close(resolve));
  });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('proxy listen timeout: ' + proxyErrors)),
      5000
    );
    proxy.stdout.on('data', chunk => {
      if (chunk.toString().includes('listening')) {
        clearTimeout(timer);
        resolve();
      }
    });
    proxy.once('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    proxy.once('exit', code => {
      clearTimeout(timer);
      reject(new Error('proxy exited ' + code + ': ' + proxyErrors));
    });
  });

  const response = await new Promise((resolve, reject) => {
    const socket = net.connect({ host: address, port });
    let data = '';
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error('proxy round-trip timeout'));
    }, 5000);
    socket.on('data', chunk => (data += chunk));
    socket.on('end', () => {
      clearTimeout(timer);
      resolve(data);
    });
    socket.on('close', () => {
      clearTimeout(timer);
      resolve(data);
    });
    socket.on('error', error => {
      clearTimeout(timer);
      reject(error);
    });
  });
  assert.equal(response, 'lab-ok');
});
