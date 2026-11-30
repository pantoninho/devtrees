/**
 * `readWorktreeBranch` (#288): a worktree's branch, read from its git `HEAD`
 * file without spawning git. Real git builds the layouts, so the reader is
 * checked against what git actually writes.
 */

import { afterEach, describe, expect, it } from "vite-plus/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readWorktreeBranch } from "./worktree-branch.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function tmpRoot(): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "dt-branch-")));
  roots.push(root);
  return root;
}

function git(cwd: string, ...args: string[]): void {
  execFileSync("git", args, { cwd, stdio: "ignore" });
}

/** A repo on `main` with one commit, plus a linked worktree on `feature`. */
function repoWithWorktree(): { readonly main: string; readonly linked: string } {
  const root = tmpRoot();
  const main = join(root, "repo");
  const linked = join(root, "feature");
  mkdirSync(main);
  git(main, "init", "-q", "-b", "main");
  git(
    main,
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@t",
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    "c",
  );
  git(main, "worktree", "add", "-q", "-b", "feature/x", linked);
  return { main, linked };
}

describe("readWorktreeBranch", () => {
  it("reads the main worktree's branch from its .git directory", () => {
    const { main } = repoWithWorktree();
    expect(readWorktreeBranch(main)).toBe("main");
  });

  it("reads a linked worktree's branch through its .git file, without refs/heads/", () => {
    const { linked } = repoWithWorktree();
    expect(readWorktreeBranch(linked)).toBe("feature/x");
  });

  it("is null for a detached HEAD", () => {
    const { linked } = repoWithWorktree();
    git(linked, "checkout", "-q", "--detach");
    expect(readWorktreeBranch(linked)).toBeNull();
  });

  it("is null when the worktree folder is gone", () => {
    const { linked } = repoWithWorktree();
    rmSync(linked, { recursive: true, force: true });
    expect(readWorktreeBranch(linked)).toBeNull();
  });

  it("is null for an unknown path, and for a folder that is not a git worktree", () => {
    expect(readWorktreeBranch("")).toBeNull();
    expect(readWorktreeBranch(tmpRoot())).toBeNull();
  });

  it("is null when the .git file names no gitdir", () => {
    const root = tmpRoot();
    writeFileSync(join(root, ".git"), "garbage\n");
    expect(readWorktreeBranch(root)).toBeNull();
  });

  it("resolves a relative gitdir against the worktree", () => {
    const root = tmpRoot();
    const wt = join(root, "wt");
    mkdirSync(join(root, "gitdirs", "wt"), { recursive: true });
    mkdirSync(wt);
    writeFileSync(join(root, "gitdirs", "wt", "HEAD"), "ref: refs/heads/rel\n");
    writeFileSync(join(wt, ".git"), "gitdir: ../gitdirs/wt\n");
    expect(readWorktreeBranch(wt)).toBe("rel");
  });
});
