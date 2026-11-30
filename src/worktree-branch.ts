/**
 * The current branch of a worktree, read straight from its git `HEAD` file
 * (issue #288). `ls` runs on a poll, so this is two small file reads per
 * instance rather than one `git` spawn each.
 *
 * A worktree's `.git` is either a directory (the main worktree) or a file
 * holding `gitdir: <path>` (a linked worktree), and `HEAD` lives in that git
 * dir. A symbolic `HEAD` of `ref: refs/heads/<name>` is on branch `<name>`;
 * anything else (a commit id, i.e. detached) has no branch.
 *
 * Best-effort: a worktree folder that is gone, a `.git` that cannot be read or
 * parsed, or a `HEAD` that is missing all read as `null`. It never throws.
 */

import { readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const BRANCH_REF_PREFIX = "ref: refs/heads/";

/** The worktree's branch name without `refs/heads/`, or `null` when there is none. */
export function readWorktreeBranch(worktreePath: string): string | null {
  if (worktreePath === "") return null;
  try {
    const head = readFileSync(join(gitDirOf(worktreePath), "HEAD"), "utf8").trim();
    return head.startsWith(BRANCH_REF_PREFIX) ? head.slice(BRANCH_REF_PREFIX.length) : null;
  } catch {
    return null;
  }
}

/** The worktree's git dir: `.git` itself, or the dir its `gitdir:` line names. Throws when unreadable. */
function gitDirOf(worktreePath: string): string {
  const dotGit = join(worktreePath, ".git");
  if (statSync(dotGit).isDirectory()) return dotGit;
  const match = /^gitdir:\s*(.+)$/m.exec(readFileSync(dotGit, "utf8"));
  if (match === null) throw new Error(`no gitdir in ${dotGit}`);
  // A relative `gitdir:` (`worktree.useRelativePaths`) is relative to the worktree.
  return resolve(worktreePath, match[1]!.trim());
}
