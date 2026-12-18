import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { formatCandidateQueue } from './discovery-lib.mjs';

const SHARDS = ['0.json', '1.json', '2.json', '3.json'];

function shard(id) {
  let sum = 0;
  for (const char of id) sum += char.codePointAt(0);
  return sum % SHARDS.length;
}

export async function readCandidateQueue(root) {
  const directory = join(root, 'data/candidates');
  let names;
  try { names = await readdir(directory); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    try { return JSON.parse(await readFile(join(root, 'data/candidates.json'), 'utf8')); }
    catch (legacyError) {
      if (legacyError.code !== 'ENOENT') throw legacyError;
      return { schema_version: '1.0', candidates: [] };
    }
  }
  if (SHARDS.some(name => !names.includes(name))) throw new Error('Candidate queue is missing a shard');
  const parts = await Promise.all(SHARDS.map(name => readFile(join(directory, name), 'utf8').then(JSON.parse)));
  const { candidates: _unused, ...metadata } = parts[0];
  if (parts.some(part => part.schema_version !== metadata.schema_version || part.updated_at !== metadata.updated_at)) {
    throw new Error('Candidate queue shards have mismatched metadata');
  }
  return { ...metadata, candidates: parts.flatMap(part => part.candidates).sort((a, b) => a.id.localeCompare(b.id)) };
}

export async function writeCandidateQueue(root, queue) {
  const directory = join(root, 'data/candidates');
  let names;
  try { names = await readdir(directory); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await writeFile(join(root, 'data/candidates.json'), formatCandidateQueue(queue));
    return;
  }
  if (SHARDS.some(name => !names.includes(name))) throw new Error('Candidate queue is missing a shard');
  const parts = SHARDS.map(() => ({ ...queue, candidates: [] }));
  for (const candidate of queue.candidates) parts[shard(candidate.id)].candidates.push(candidate);
  await Promise.all(parts.map((part, index) => writeFile(join(directory, SHARDS[index]), formatCandidateQueue(part))));
}
