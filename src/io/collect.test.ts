import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { fromPaste, fromZip, ignoredPath, maybeSource, parseGitHubUrl } from './collect';

describe('collect', () => {
  it('reads a zip, drops the common root and skips build output and binaries', async () => {
    const zip = zipSync({
      'proj/src/A.java': strToU8('class A {}'),
      'proj/src/B.java': strToU8('class B extends A {}'),
      'proj/node_modules/x/index.js': strToU8('x'),
      'proj/logo.png': new Uint8Array([1, 2, 3]),
    });
    const out = await fromZip(zip);
    expect(out.files.map((f) => f.path)).toEqual(['src/A.java', 'src/B.java']);
    expect(out.skipped).toEqual([{ path: 'logo.png', reason: 'binary' }]);
  });

  it('names a Java paste after its type', () => {
    expect(fromPaste('public class Circle extends Shape {}', 'java').files[0]!.path).toBe('Circle.java');
    expect(fromPaste('echo hi', 'bash').files[0]!.path).toBe('script.sh');
  });

  it('parses GitHub URLs with and without a branch and folder', () => {
    expect(parseGitHubUrl('https://github.com/o/r')).toEqual({ owner: 'o', repo: 'r', ref: undefined, dir: undefined });
    expect(parseGitHubUrl('github.com/o/r.git')?.repo).toBe('r');
    expect(parseGitHubUrl('https://github.com/o/r/tree/dev/src/main/java')).toEqual({
      owner: 'o',
      repo: 'r',
      ref: 'dev',
      dir: 'src/main/java',
    });
    expect(parseGitHubUrl('https://gitlab.com/o/r')).toBeUndefined();
  });

  it('knows which paths to ignore and which may hold source', () => {
    expect(ignoredPath('a/.git/config')).toBe(true);
    expect(ignoredPath('target/classes/A.class')).toBe(true);
    expect(ignoredPath('src/Main.java')).toBe(false);
    expect(maybeSource('scripts/vp')).toBe(true);
    expect(maybeSource('README.md')).toBe(false);
  });
});
