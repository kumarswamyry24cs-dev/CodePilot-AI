import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const appSource = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');

test('frontend exposes workspace, testing, history, and analytics screens', () => {
  assert.match(appSource, /'workspaces'/);
  assert.match(appSource, /'tests'/);
  assert.match(appSource, /'history'/);
  assert.match(appSource, /'analytics'/);
});

test('frontend supports required review languages', () => {
  ['javascript', 'typescript', 'python', 'java', 'cpp', 'go', 'sql'].forEach((language) => {
    assert.match(appSource, new RegExp(`'${language}'`));
  });
});
