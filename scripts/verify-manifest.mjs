// Audits the production manifest against TubeSift's permission policy (docs/SECURITY.md).
// Fails the build if any permission, host access, background worker, remote code vector or
// test-only key appears that has not been explicitly approved.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, '.output', 'chrome-mv3');
const manifest = JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8'));

const ALLOWED_PERMISSIONS = ['storage'];
const ALLOWED_CONTENT_SCRIPT_MATCHES = ['https://www.youtube.com/*'];
const MAX_PACKAGE_BYTES = 1024 * 1024;

const failures = [];
const fail = (message) => failures.push(message);
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

if (manifest.manifest_version !== 3) fail('manifest_version must be 3');

const permissions = manifest.permissions ?? [];
if (!sameSet(permissions, ALLOWED_PERMISSIONS)) {
  fail(
    `permissions must be exactly ${JSON.stringify(ALLOWED_PERMISSIONS)}, got ${JSON.stringify(permissions)}`,
  );
}
for (const key of ['host_permissions', 'optional_permissions', 'optional_host_permissions']) {
  if (manifest[key]?.length) fail(`${key} must be absent, got ${JSON.stringify(manifest[key])}`);
}
if (manifest.background) fail('no background service worker is approved');
if (manifest.key) fail('production manifest must not contain the e2e `key`');
if (manifest.externally_connectable) fail('externally_connectable must be absent');
if (manifest.web_accessible_resources?.length) {
  fail('web_accessible_resources must be absent unless a reviewed feature requires it');
}
if (manifest.content_security_policy) fail('custom content_security_policy must be absent');

const scripts = manifest.content_scripts ?? [];
const matches = scripts.flatMap((s) => s.matches ?? []);
if (!sameSet([...new Set(matches)], ALLOWED_CONTENT_SCRIPT_MATCHES)) {
  fail(
    `content script matches must be ${JSON.stringify(ALLOWED_CONTENT_SCRIPT_MATCHES)}, got ${JSON.stringify(matches)}`,
  );
}
if (scripts.some((s) => s.all_frames)) fail('content scripts must not run in all frames');
if (scripts.some((s) => s.world === 'MAIN')) fail('content scripts must run in the isolated world');

// Package size budget (prompt §15: preferably < 1 MB).
const sizeOf = (dir) =>
  readdirSync(dir).reduce((sum, name) => {
    const path = join(dir, name);
    const stat = statSync(path);
    return sum + (stat.isDirectory() ? sizeOf(path) : stat.size);
  }, 0);
const totalBytes = sizeOf(outDir);
if (totalBytes > MAX_PACKAGE_BYTES)
  fail(`package is ${totalBytes} bytes, budget is ${MAX_PACKAGE_BYTES}`);

// Remote-code vectors in the shipped JavaScript.
const jsFiles = [];
const collect = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) collect(path);
    else if (name.endsWith('.js')) jsFiles.push(path);
  }
};
collect(outDir);
for (const file of jsFiles) {
  const code = readFileSync(file, 'utf8');
  if (/<script[^>]+src=["']https?:/i.test(code)) fail(`${file}: references a remote script`);
  if (/\bimportScripts\(\s*["']https?:/.test(code)) fail(`${file}: imports a remote script`);
}

if (failures.length) {
  console.error('Manifest audit FAILED:');
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(
  `Manifest audit passed: permissions=${JSON.stringify(permissions)}, matches=${JSON.stringify(matches)}, ` +
    `package=${totalBytes} bytes across ${jsFiles.length} JS files.`,
);
