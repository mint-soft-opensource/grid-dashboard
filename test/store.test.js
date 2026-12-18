import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readJson, writeJsonAtomic } from '../src/main/store.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gd-store-'));
const accept = (v) => ({ ok: true, value: v });

test('readJson: 파일 없으면 fallback, recovered false', () => {
  const r = readJson(path.join(tmp(), 'none.json'), accept, { a: 1 });
  assert.deepEqual(r, { value: { a: 1 }, recovered: false });
});

const baks = (dir) => fs.readdirSync(dir).filter((n) => n.endsWith('.bak'));

test('readJson: 깨진 JSON 은 .bak 으로 옮기고 fallback', () => {
  const dir = tmp();
  const f = path.join(dir, 'd.json');
  fs.writeFileSync(f, '{ broken');
  const r = readJson(f, accept, { a: 1 });
  assert.deepEqual(r, { value: { a: 1 }, recovered: true });
  assert.equal(baks(dir).length, 1);
  assert.equal(fs.existsSync(f), false);
});

test('readJson: 두 번 손상돼도 이전 백업을 덮어쓰지 않음 (리뷰 M3)', async () => {
  const dir = tmp();
  const f = path.join(dir, 'd.json');
  fs.writeFileSync(f, '{ one');
  readJson(f, accept, null);
  await new Promise((r) => setTimeout(r, 5));
  fs.writeFileSync(f, '{ two');
  readJson(f, accept, null);
  assert.equal(baks(dir).length, 2);
});

test('readJson: UTF-8 BOM 이 붙은 파일도 정상으로 읽음 (리뷰 M3)', () => {
  const dir = tmp();
  const f = path.join(dir, 'd.json');
  fs.writeFileSync(f, '\uFEFF{"a":2}');
  assert.deepEqual(readJson(f, accept, null), { value: { a: 2 }, recovered: false });
});

test('readJson: 읽기 오류(디렉터리 등)는 던지지 않고 fallback (리뷰 M3)', () => {
  const dir = tmp();
  assert.deepEqual(readJson(dir, accept, { a: 3 }).value, { a: 3 });
});

test('readJson: 검증 실패도 .bak 으로 옮기고 fallback', () => {
  const dir = tmp();
  const f = path.join(dir, 'd.json');
  fs.writeFileSync(f, '{"x":1}');
  const r = readJson(f, () => ({ ok: false, error: 'bad' }), { a: 1 });
  assert.equal(r.recovered, true);
  assert.equal(baks(dir).length, 1);
});

test('writeJsonAtomic 후 readJson 은 같은 값, 임시 파일 남지 않음', async () => {
  const dir = tmp();
  const f = path.join(dir, 'd.json');
  await writeJsonAtomic(f, { a: [1, 2] });
  await writeJsonAtomic(f, { a: [3] });
  assert.deepEqual(readJson(f, accept, null), { value: { a: [3] }, recovered: false });
  assert.deepEqual(fs.readdirSync(dir), ['d.json']);
});

test('writeJsonAtomicSync: 동기 저장 후 같은 값, 임시 파일 없음', async () => {
  const { writeJsonAtomicSync } = await import('../src/main/store.js');
  const dir = tmp();
  const f = path.join(dir, 'w.json');
  writeJsonAtomicSync(f, { x: 1 });
  assert.deepEqual(readJson(f, accept, null).value, { x: 1 });
  assert.deepEqual(fs.readdirSync(dir), ['w.json']);
});
