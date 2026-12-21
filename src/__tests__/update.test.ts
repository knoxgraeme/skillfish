/**
 * Tests for the update command.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { invokeCli } from './invoke-cli.js';

describe('update command', () => {
  it('shows help with --help', () => {
    const { stdout, exitCode } = invokeCli(['update', '--help']);

    expect(exitCode).toBe(0);
    expect(stdout).toContain('Check for and apply updates');
    expect(stdout).toContain('--yes');
  });

  it('outputs valid JSON with --json flag', () => {
    const { stdout, exitCode } = invokeCli(['--json', 'update']);

    expect(exitCode).toBe(0);
    expect(() => JSON.parse(stdout)).not.toThrow();

    const output = JSON.parse(stdout);
    expect(output).toHaveProperty('success');
    expect(output).toHaveProperty('exit_code');
    expect(output).toHaveProperty('errors');
    expect(output).toHaveProperty('outdated');
    expect(output).toHaveProperty('updated');
    expect(Array.isArray(output.outdated)).toBe(true);
    expect(Array.isArray(output.updated)).toBe(true);
    expect(Array.isArray(output.errors)).toBe(true);
  });

  it('accepts --yes flag with --json', () => {
    const { stdout, exitCode } = invokeCli(['--json', 'update', '--yes']);

    // Should exit successfully (no tracked skills in test environment)
    expect(exitCode).toBe(0);

    const output = JSON.parse(stdout);
    expect(output.success).toBe(true);
    expect(output.outdated).toEqual([]);
    expect(output.updated).toEqual([]);
  });

  it('returns success when no tracked skills found', () => {
    const { stdout, exitCode } = invokeCli(['--json', 'update']);

    expect(exitCode).toBe(0);

    const output = JSON.parse(stdout);
    expect(output.success).toBe(true);
    expect(output.outdated).toEqual([]);
  });

  it('returns valid exit_code in JSON output', () => {
    const { stdout, exitCode } = invokeCli(['--json', 'update']);

    expect(exitCode).toBe(0);

    const output = JSON.parse(stdout);
    expect(output.exit_code).toBe(0);
  });

  describe('manifest-installed skills (#94)', () => {
    let home: string;
    let cwd: string;

    beforeEach(() => {
      home = mkdtempSync(join(tmpdir(), 'skillfish-update-home-'));
      cwd = mkdtempSync(join(tmpdir(), 'skillfish-update-cwd-'));
    });

    afterEach(() => {
      rmSync(home, { recursive: true, force: true });
      rmSync(cwd, { recursive: true, force: true });
    });

    it('checks skills with source "manifest" instead of skipping them', () => {
      const skillDir = join(home, '.claude', 'skills', 'stale-skill');
      mkdirSync(skillDir, { recursive: true });
      writeFileSync(join(skillDir, 'SKILL.md'), '---\nname: stale-skill\n---\n');
      writeFileSync(
        join(skillDir, '.skillfish.json'),
        JSON.stringify({
          version: 2,
          name: 'stale-skill',
          // Repo that does not exist: any check attempt produces an error,
          // whereas a skipped skill produces none.
          owner: 'skillfish-test-nonexistent-owner-94',
          repo: 'nonexistent-repo-94',
          path: '.',
          branch: 'main',
          sha: '0000000000000000000000000000000000000000',
          source: 'manifest',
        }),
      );

      const { stdout } = invokeCli(['--json', 'update'], {
        cwd,
        env: { HOME: home, USERPROFILE: home, DO_NOT_TRACK: '1' },
      });

      const output = JSON.parse(stdout);
      // Before the fix, manifest skills were filtered out and the command reported
      // success with nothing outdated. Now the skill is checked, so the lookup
      // against the nonexistent repo surfaces as an error mentioning it.
      expect(output.success).toBe(false);
      expect(output.errors.join('\n')).toContain('stale-skill');
    }, 60_000);
  });
});
