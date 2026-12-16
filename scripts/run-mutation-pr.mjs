import { execFileSync, spawnSync } from 'node:child_process';
import console from 'node:console';
import { existsSync } from 'node:fs';
import process from 'node:process';

function resolveBaseRef() {
  const candidates = [];
  if (process.env.GITHUB_BASE_REF) {
    candidates.push(`origin/${process.env.GITHUB_BASE_REF}`);
  }
  candidates.push('origin/main', 'origin/master', 'main', 'master');

  for (const ref of candidates) {
    try {
      execFileSync('git', ['rev-parse', '--verify', '--quiet', ref], { stdio: 'ignore' });
      return ref;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

const EXCLUDED_FILES = new Set([
  'api/_utils/mockDataGenerator.ts',
  'api/_utils/mockRedis.ts',
]);

function isMutatableTarget(filePath) {
  if (!filePath.endsWith('.ts')) return false;
  if (filePath.endsWith('.test.ts') || filePath.endsWith('.d.ts')) return false;
  if (EXCLUDED_FILES.has(filePath)) return false;
  if (!existsSync(filePath)) return false;

  return (
    filePath === 'types.ts' ||
    filePath.startsWith('utils/') ||
    filePath.startsWith('services/') ||
    filePath.startsWith('hooks/') ||
    filePath.startsWith('api/') ||
    filePath === 'components/EventDetail/teamUtils.ts' ||
    filePath.startsWith('components/EventDetail/hooks/')
  );
}

const baseRef = resolveBaseRef();
if (!baseRef) {
  console.log('No base git ref found (origin/main or origin/master); skipping PR mutation check.');
  process.exit(0);
}

const diffOutput = execFileSync(
  'git',
  ['diff', '--name-only', '--diff-filter=ACMR', `${baseRef}...HEAD`],
  { encoding: 'utf8' }
);

const changedTargets = diffOutput
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
  .filter(isMutatableTarget);

if (changedTargets.length === 0) {
  console.log(`No mutatable source files changed relative to ${baseRef}; skipping Stryker PR check.`);
  process.exit(0);
}

console.log(`Running incremental Stryker on ${changedTargets.length} changed file(s): ${changedTargets.join(', ')}`);

const extraArgs = process.argv.slice(2);
const result = spawnSync(
  'npx',
  ['stryker', 'run', '--incremental', '--mutate', changedTargets.join(','), ...extraArgs],
  { stdio: 'inherit', shell: process.platform === 'win32' }
);

process.exit(result.status ?? 1);
