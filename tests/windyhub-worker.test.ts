import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {GET} from '../app/offline-session.json/route';

test('legacy owner check drops saved reports without redirecting to the previous login', async () => {
  const response = GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('location'), null);
  assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  // Every valid legacy manifest had a string owner, including "public".
  assert.deepEqual(await response.json(), {owner: null});
});

test('root worker relinquishes control and only removes WindyHub caches', async () => {
  type Hook = (event: {waitUntil: (work: Promise<void>) => void}) => void;
  const hooks = new Map<string, Hook>();
  const names = new Set(['windy-offline-v1-meta', 'windy-offline-v2-meta',
    'windy-offline-v2-snapshot-1234', 'windy-other', 'group-portal']);
  const calls: string[] = [];
  const self = {
    addEventListener: (type: string, fn: Hook) => hooks.set(type, fn),
    skipWaiting: async () => {calls.push('skip');},
    caches: {keys: async () => [...names], delete: async (name: string) => names.delete(name)},
    clients: {
      claim: async () => {calls.push('claim');},
      matchAll: async () => ['/?filter=x', '/index.html', '/offline-shell.html', '/login', '/admin', '/windyhub']
        .map(path => ({url: 'https://portal.example' + path, postMessage: (message: {type: string}) => {
          assert.equal(message.type, 'WINDY_OFFLINE_UPDATED');
          calls.push(path);
        }}))
    },
    registration: {unregister: async () => {calls.push('unregister');}}
  };
  runInNewContext(await readFile('public/sw.js', 'utf8'), {self, URL});
  assert.equal(hooks.has('fetch'), false);
  async function dispatch(type: string) {
    const hook = hooks.get(type);
    assert.ok(hook);
    let work: Promise<void> | undefined;
    hook({waitUntil: task => {work = task;}});
    assert.ok(work);
    await work;
  }
  await dispatch('install');
  await dispatch('activate');
  assert.deepEqual([...names], ['windy-other', 'group-portal']);
  assert.deepEqual(calls, ['skip','claim','/?filter=x','/index.html','/offline-shell.html','unregister']);
});
