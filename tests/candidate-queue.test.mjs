import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readCandidateQueue, writeCandidateQueue } from '../scripts/candidate-queue.mjs';

test('sharded candidate queue preserves every candidate and review', async () => {
  const root = await mkdtemp(join(tmpdir(), 'model-tracker-candidates-'));
  try {
    await mkdir(join(root, 'data/candidates'), { recursive: true });
    const metadata = { schema_version: '1.0', updated_at: '2026-12-18T00:00:00Z' };
    const candidates = Array.from({ length: 40 }, (_, index) => ({
      id: `source:model-${index}`, status: index % 2 ? 'pending' : 'tracked',
      reason: 'Verified review decision', sources: [{ url: `https://example.com/${index}` }],
    }));
    const { formatCandidateQueue } = await import('../scripts/discovery-lib.mjs');
    for (let index = 0; index < 4; index++) {
      await writeFile(join(root, `data/candidates/${index}.json`), formatCandidateQueue({ ...metadata, candidates: [] }));
    }
    await writeCandidateQueue(root, { ...metadata, candidates });
    const restored = await readCandidateQueue(root);
    assert.deepEqual(restored, { ...metadata, candidates: [...candidates].sort((a, b) => a.id.localeCompare(b.id)) });
    const counts = await Promise.all(Array.from({ length: 4 }, (_, index) => readFile(join(root, `data/candidates/${index}.json`), 'utf8').then(JSON.parse).then(part => part.candidates.length)));
    assert.equal(counts.reduce((sum, count) => sum + count, 0), candidates.length);
    assert.ok(counts.every(count => count > 0));
  } finally { await rm(root, { recursive: true, force: true }); }
});
