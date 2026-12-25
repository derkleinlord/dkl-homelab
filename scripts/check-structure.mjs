import { statSync } from 'node:fs';

const requiredFiles = [
  'AGENTS.md',
  'README.md',
  'package.json',
  'apps/frontend/index.html',
  'apps/frontend/package.json',
  'apps/frontend/tsconfig.json',
];
const requiredDirectories = ['apps/frontend/src'];

function hasType(path, predicate) {
  const stat = statSync(path, { throwIfNoEntry: false });
  return stat !== undefined && predicate(stat);
}

const invalidPaths = [
  ...requiredFiles.filter((path) => !hasType(path, (stat) => stat.isFile())),
  ...requiredDirectories.filter((path) => !hasType(path, (stat) => stat.isDirectory())),
];

if (invalidPaths.length) {
  console.error('Fehlende oder ungültige Projektpfade:\n' + invalidPaths.join('\n'));
  process.exitCode = 1;
}
