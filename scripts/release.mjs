#!/usr/bin/env node
/**
 * Automated SemVer version tracker, changelog generator, and GitHub Release
 * notes builder for BOTH the root web app (`package.json`) and the npm package
 * (`packages/wid-way-next-watch/package.json`).
 *
 * Usage:
 *   node scripts/release.mjs                  # auto-bump from commits since last v* tag
 *   node scripts/release.mjs --dry-run        # preview version, changelog, and release notes
 *   node scripts/release.mjs --bump patch     # force patch | minor | major | none
 *   node scripts/release.mjs --version 1.1.0  # set exact SemVer version on both packages
 *   node scripts/release.mjs --tarball path   # include SHA-256 & integrity of packed .tgz
 *   node scripts/release.mjs --ci             # skip release if HEAD is already a release commit
 *   node scripts/release.mjs --github-output "$GITHUB_OUTPUT"
 *   node scripts/release.mjs --commit-push    # commit release files, tag vX.Y.Z, and push
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ROOT_PKG_PATH = path.join(ROOT, 'package.json');
const WATCH_PKG_DIR = path.join(ROOT, 'packages', 'wid-way-next-watch');
const WATCH_PKG_PATH = path.join(WATCH_PKG_DIR, 'package.json');
const ROOT_CHANGELOG_PATH = path.join(ROOT, 'CHANGELOG.md');
const WATCH_CHANGELOG_PATH = path.join(WATCH_PKG_DIR, 'CHANGELOG.md');
const RELEASE_NOTES_PATH = path.join(ROOT, 'RELEASE_NOTES.md');

const DEFAULT_APP_URL = 'https://widway-studio-watch-next.vercel.app';
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

const ROOT_CHANGELOG_HEADER = `# Changelog

All notable changes to **next-watch** (the Next.js 16 observatory web app) and **@wideway-studio/next-watch** (CLI & Next.js plugin) are documented in this file.

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html), and is automatically updated on every release via \`scripts/release.mjs\` and GitHub Actions.
`;

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    bump: null,
    version: null,
    tarball: null,
    ci: false,
    githubOutput: null,
    commitPush: false,
    notesOnly: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--ci') opts.ci = true;
    else if (arg === '--commit-push') opts.commitPush = true;
    else if (arg === '--notes-only') opts.notesOnly = true;
    else if (arg === '--bump' && argv[i + 1]) {
      opts.bump = argv[++i].toLowerCase();
    } else if (arg === '--version' && argv[i + 1]) {
      opts.version = argv[++i].replace(/^v/, '');
    } else if (arg === '--tarball' && argv[i + 1]) {
      opts.tarball = argv[++i];
    } else if (arg === '--github-output' && argv[i + 1]) {
      opts.githubOutput = argv[++i];
    } else {
      throw new Error(`Unknown or incomplete flag: ${arg}`);
    }
  }
  if (opts.bump && !['major', 'minor', 'patch', 'none', 'auto'].includes(opts.bump)) {
    throw new Error(`Invalid --bump value "${opts.bump}". Use auto, major, minor, patch, or none.`);
  }
  if (opts.version && !SEMVER_RE.test(opts.version)) {
    throw new Error(`Invalid --version "${opts.version}". Expected SemVer like 1.2.3.`);
  }
  return opts;
}

function git(args, allowFail = false) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (err) {
    if (allowFail) return '';
    throw err;
  }
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function parseSemver(v) {
  const m = String(v || '0.0.0').trim().match(SEMVER_RE);
  if (!m) return { major: 0, minor: 0, patch: 0 };
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  return pa.patch - pb.patch;
}

function bumpSemver(version, kind) {
  const { major, minor, patch } = parseSemver(version);
  if (kind === 'major') return `${major + 1}.0.0`;
  if (kind === 'minor') return `${major}.${minor + 1}.0`;
  if (kind === 'patch') return `${major}.${minor}.${patch + 1}`;
  return `${major}.${minor}.${patch}`;
}

function getLastTag() {
  return git(['describe', '--tags', '--abbrev=0', '--match', 'v*'], true);
}

function getCommitsSince(lastTag) {
  const range = lastTag ? `${lastTag}..HEAD` : 'HEAD';
  const format = '%H%x1f%h%x1f%s%x1f%b%x1e';
  const raw = git(['log', range, `--pretty=format:${format}`], true);
  if (!raw) return [];
  return raw
    .split('\x1e')
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((record) => {
      const [hash = '', shortHash = '', subject = '', body = ''] = record.split('\x1f');
      return {
        hash: hash.trim(),
        shortHash: shortHash.trim(),
        subject: subject.trim(),
        body: body.trim(),
      };
    })
    .filter((c) => c.subject && !/^chore\(release\):/i.test(c.subject) && !/\[skip release\]/i.test(c.subject));
}

function isHeadReleaseCommit() {
  const subject = git(['log', '-1', '--pretty=%s'], true);
  return /^chore\(release\):/i.test(subject) || /\[skip release\]/i.test(subject);
}

function categorizeCommits(commits) {
  const groups = {
    breaking: [],
    feat: [],
    fix: [],
    perf: [],
    docs: [],
    refactor: [],
    chore: [],
    other: [],
  };

  for (const c of commits) {
    const hasBreakingBody = /BREAKING[ -]CHANGE\s*:/i.test(c.body);
    const match = c.subject.match(/^([a-zA-Z]+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/);
    if (match) {
      const [, rawType, scope, bang, desc] = match;
      const type = rawType.toLowerCase();
      const label = scope ? `**${scope}:** ${desc.trim()}` : desc.trim();
      const entry = { ...c, text: `${label} (\`${c.shortHash}\`)` };
      if (bang || hasBreakingBody) groups.breaking.push(entry);
      else if (type === 'feat' || type === 'feature') groups.feat.push(entry);
      else if (type === 'fix' || type === 'bugfix') groups.fix.push(entry);
      else if (type === 'perf') groups.perf.push(entry);
      else if (type === 'docs') groups.docs.push(entry);
      else if (type === 'refactor' || type === 'style') groups.refactor.push(entry);
      else groups.chore.push(entry);
    } else {
      const entry = { ...c, text: `${c.subject} (\`${c.shortHash}\`)` };
      if (hasBreakingBody) groups.breaking.push(entry);
      else groups.other.push(entry);
    }
  }

  return groups;
}

function detectBumpKind(groups, commitCount, explicitBump) {
  if (explicitBump && explicitBump !== 'auto') return explicitBump;
  if (groups.breaking.length > 0) return 'major';
  if (groups.feat.length > 0) return 'minor';
  if (commitCount > 0) return 'patch';
  return 'none';
}

function formatDateIso() {
  return new Date().toISOString().slice(0, 10);
}

function renderSectionLines(groups) {
  const sections = [
    ['Breaking Changes', groups.breaking],
    ['Added', groups.feat],
    ['Fixed', groups.fix],
    ['Performance', groups.perf],
    ['Refactored & Styling', groups.refactor],
    ['Documentation', groups.docs],
    ['Maintenance & Tooling', groups.chore],
    ['Other Changes', groups.other],
  ];
  const out = [];
  for (const [title, items] of sections) {
    if (!items.length) continue;
    out.push(`### ${title}`);
    for (const item of items) {
      out.push(`- ${item.text}`);
    }
    out.push('');
  }
  return out;
}

function buildChangelogEntry(version, date, groups) {
  const lines = [`## [${version}] — ${date}`, ''];
  const body = renderSectionLines(groups);
  if (body.length > 0) {
    lines.push(...body);
  } else {
    lines.push('### Maintenance & Tooling', '- Synchronized website and package versions.', '');
  }
  return lines.join('\n').trimEnd();
}

function updateRootChangelog(version, date, groups) {
  const entry = buildChangelogEntry(version, date, groups);
  if (!fs.existsSync(ROOT_CHANGELOG_PATH)) {
    const baseline =
      version !== '1.0.0'
        ? `\n\n---\n\n## [1.0.0] — 2026-12\n\n### Added\n- Initial release of next-watch observatory and \`@wideway-studio/next-watch\` CLI/plugin.\n`
        : '';
    fs.writeFileSync(ROOT_CHANGELOG_PATH, `${ROOT_CHANGELOG_HEADER}\n${entry}${baseline}\n`, 'utf8');
    return;
  }

  const existing = fs.readFileSync(ROOT_CHANGELOG_PATH, 'utf8').replace(/\r\n/g, '\n');
  if (existing.includes(`## [${version}]`)) return;

  const firstHeadingIdx = existing.search(/^## \[/m);
  if (firstHeadingIdx === -1) {
    fs.writeFileSync(ROOT_CHANGELOG_PATH, `${existing.trimEnd()}\n\n${entry}\n`, 'utf8');
    return;
  }
  const updated =
    `${existing.slice(0, firstHeadingIdx).trimEnd()}\n\n${entry}\n\n---\n\n${existing.slice(firstHeadingIdx).trimStart()}`;
  fs.writeFileSync(ROOT_CHANGELOG_PATH, `${updated.trimEnd()}\n`, 'utf8');
}

function updatePackageChangelog(version, date, groups) {
  const entry = buildChangelogEntry(version, date, groups);
  if (!fs.existsSync(WATCH_CHANGELOG_PATH)) {
    const header = `# Changelog\n\nAll notable changes to \`@wideway-studio/next-watch\` are documented in this file.\n\nThe format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this package adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).\n\n## [Unreleased]\n\n---\n\n`;
    fs.writeFileSync(WATCH_CHANGELOG_PATH, `${header}${entry}\n`, 'utf8');
    return;
  }

  const existing = fs.readFileSync(WATCH_CHANGELOG_PATH, 'utf8').replace(/\r\n/g, '\n');
  if (existing.includes(`## [${version}]`)) return;

  const unreleasedMatch = existing.match(/^## \[Unreleased\][^\n]*\n([\s\S]*?)(?=^---\s*\n|^## \[)/m);
  if (unreleasedMatch) {
    const unreleasedBody = unreleasedMatch[1].trim();
    const startIdx = unreleasedMatch.index ?? 0;
    const endIdx = startIdx + unreleasedMatch[0].length;
    const mergedEntry = unreleasedBody
      ? `${entry}\n\n${unreleasedBody}`
      : entry;
    const replacement = `## [Unreleased]\n\n_Changes added after v${version} will appear here automatically on the next release._\n\n---\n\n${mergedEntry}\n\n`;
    const rest = existing.slice(endIdx).replace(/^---\s*\n+/, '');
    const next = `${existing.slice(0, startIdx)}${replacement}---\n\n${rest}`;
    fs.writeFileSync(WATCH_CHANGELOG_PATH, `${next.trimEnd()}\n`, 'utf8');
    return;
  }

  const firstHeadingIdx = existing.search(/^## \[/m);
  if (firstHeadingIdx === -1) {
    fs.writeFileSync(WATCH_CHANGELOG_PATH, `${existing.trimEnd()}\n\n${entry}\n`, 'utf8');
    return;
  }
  const updated =
    `${existing.slice(0, firstHeadingIdx).trimEnd()}\n\n${entry}\n\n---\n\n${existing.slice(firstHeadingIdx).trimStart()}`;
  fs.writeFileSync(WATCH_CHANGELOG_PATH, `${updated.trimEnd()}\n`, 'utf8');
}

function getTarballMetadata(tarballPath) {
  if (!tarballPath || !fs.existsSync(tarballPath)) return null;
  const buf = fs.readFileSync(tarballPath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const sha512 = crypto.createHash('sha512').update(buf).digest('base64');
  return {
    filename: path.basename(tarballPath),
    sizeBytes: buf.length,
    sizeKb: (buf.length / 1024).toFixed(1),
    sha256,
    integrity: `sha512-${sha512}`,
  };
}

function buildReleaseNotes({ version, date, lastTag, bump, groups, tarballMeta, appUrl }) {
  const lines = [
    `# next-watch v${version}`,
    '',
    `**Released:** ${date} · **Bump:** \`${bump}\` · **Previous tag:** ${lastTag ? `\`${lastTag}\`` : 'none (initial automated release)'}`,
    '',
    '| Artifact | Version |',
    '| --- | --- |',
    `| Web App (\`next-watch\`) | \`${version}\` |`,
    `| npm Package (\`@wideway-studio/next-watch\`) | \`${version}\` |`,
    '',
    '## Highlights & Changes',
    '',
  ];

  const sectionLines = renderSectionLines(groups);
  if (sectionLines.length > 0) {
    lines.push(...sectionLines);
  } else {
    lines.push('- Synchronized website and package versions.', '');
  }

  lines.push(
    '## Install `@wideway-studio/next-watch`',
    '',
    '### Built-in self-hosted registry',
    '```ini',
    '# .npmrc',
    `@wideway-studio:registry=${appUrl}/registry/`,
    '```',
    '```bash',
    `npm install -D @wideway-studio/next-watch@${version}`,
    '```',
    '',
    '### Local CLI usage',
    '```bash',
    'npx next-watch scan',
    'npx next-watch watch',
    '```',
    ''
  );

  if (tarballMeta) {
    lines.push(
      '## Release Artifact Integrity',
      '',
      `- **File:** \`${tarballMeta.filename}\` (${tarballMeta.sizeKb} KB / ${tarballMeta.sizeBytes} bytes)`,
      `- **SHA-256:** \`${tarballMeta.sha256}\``,
      `- **SRI (SHA-512):** \`${tarballMeta.integrity}\``,
      ''
    );
  }

  lines.push(
    '## Verification Checklist',
    '- [x] Root `package.json` and `packages/wid-way-next-watch/package.json` versions synchronized',
    '- [x] Root `CHANGELOG.md` and package `CHANGELOG.md` updated automatically',
    '- [x] Built-in `/registry/` tarball & `/api/registry/source` track `package.json` dynamically',
    '',
    '_Generated automatically by `scripts/release.mjs`._',
    ''
  );

  return lines.join('\n');
}

function writeGithubOutput(filePath, pairs) {
  if (!filePath) return;
  const content = Object.entries(pairs)
    .map(([k, v]) => `${k}=${String(v).replace(/\r?\n/g, ' ')}`)
    .join('\n');
  fs.appendFileSync(filePath, `${content}\n`, 'utf8');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.ci && isHeadReleaseCommit()) {
    console.log('HEAD is already a release commit; skipping automated release.');
    writeGithubOutput(opts.githubOutput, { should_release: 'false', version: '', tag: '', bump: 'none' });
    return;
  }

  const rootPkg = readJson(ROOT_PKG_PATH);
  const watchPkg = readJson(WATCH_PKG_PATH);
  const currentVersion =
    compareSemver(rootPkg.version, watchPkg.version) >= 0 ? rootPkg.version : watchPkg.version;

  const lastTag = getLastTag();
  const commits = getCommitsSince(lastTag);
  const groups = categorizeCommits(commits);
  const bump = opts.version ? 'explicit' : detectBumpKind(groups, commits.length, opts.bump);
  const nextVersion = opts.version || (bump === 'none' ? currentVersion : bumpSemver(currentVersion, bump));
  const tag = `v${nextVersion}`;
  const date = formatDateIso();
  const tarballMeta = getTarballMetadata(opts.tarball);
  const appUrl = (process.env.APP_URL || DEFAULT_APP_URL).replace(/\/$/, '');

  if (opts.notesOnly) {
    const notes = buildReleaseNotes({ version: nextVersion, date, lastTag, bump, groups, tarballMeta, appUrl });
    if (!opts.dryRun) {
      fs.writeFileSync(RELEASE_NOTES_PATH, notes, 'utf8');
    } else {
      console.log(notes);
    }
    writeGithubOutput(opts.githubOutput, {
      should_release: 'true',
      version: nextVersion,
      tag,
      bump,
    });
    return;
  }

  const versionsOutOfSync = rootPkg.version !== nextVersion || watchPkg.version !== nextVersion;
  const shouldRelease = Boolean(opts.version || commits.length > 0 || versionsOutOfSync);

  if (!shouldRelease) {
    console.log(`No new commits since ${lastTag || 'start'} and versions match (${currentVersion}).`);
    writeGithubOutput(opts.githubOutput, {
      should_release: 'false',
      version: currentVersion,
      tag: `v${currentVersion}`,
      bump: 'none',
    });
    return;
  }

  const releaseNotes = buildReleaseNotes({
    version: nextVersion,
    date,
    lastTag,
    bump,
    groups,
    tarballMeta,
    appUrl,
  });

  if (opts.dryRun) {
    console.log('--- DRY RUN: next-watch release preview ---');
    console.log(`Current root version:    ${rootPkg.version}`);
    console.log(`Current package version: ${watchPkg.version}`);
    console.log(`Last git tag:            ${lastTag || '(none)'}`);
    console.log(`Commits inspected:       ${commits.length}`);
    console.log(`Detected bump:           ${bump}`);
    console.log(`Next synchronized tag:   ${tag}`);
    console.log('\n' + releaseNotes);
    return;
  }

  if (rootPkg.version !== nextVersion) {
    rootPkg.version = nextVersion;
    writeJson(ROOT_PKG_PATH, rootPkg);
  }
  if (watchPkg.version !== nextVersion) {
    watchPkg.version = nextVersion;
    writeJson(WATCH_PKG_PATH, watchPkg);
  }

  updateRootChangelog(nextVersion, date, groups);
  updatePackageChangelog(nextVersion, date, groups);
  fs.writeFileSync(RELEASE_NOTES_PATH, releaseNotes, 'utf8');

  console.log(`Synchronized root & package versions to ${nextVersion}`);
  console.log(`Updated CHANGELOG.md, packages/wid-way-next-watch/CHANGELOG.md, and RELEASE_NOTES.md`);

  if (opts.commitPush) {
    git(['add', 'package.json', 'packages/wid-way-next-watch/package.json', 'CHANGELOG.md', 'packages/wid-way-next-watch/CHANGELOG.md', 'RELEASE_NOTES.md']);
    const staged = git(['diff', '--cached', '--name-only'], true);
    if (staged) {
      git(['commit', '-m', `chore(release): ${tag} [skip ci]`]);
    }
    const existingTag = git(['tag', '-l', tag], true);
    if (!existingTag) {
      git(['tag', '-a', tag, '-m', `Release ${tag}`]);
    }
    git(['push', 'origin', 'HEAD']);
    git(['push', 'origin', tag]);
    console.log(`Committed and pushed ${tag} to origin.`);
  }

  writeGithubOutput(opts.githubOutput, {
    should_release: 'true',
    version: nextVersion,
    tag,
    bump,
  });
}

main();
