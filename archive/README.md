# Archived code

Retired code is preserved here for reference and possible restoration. It is not imported by the application, included by the TypeScript project, or run by Vitest.

## November 29, 2026 cleanup

`2026-11-29-codebase-cleanup/` contains the exact pre-cleanup originals of every source or test file changed or removed in that cleanup. Original relative paths are preserved under `src/` and `tests/`.

Deleted modules and their tests are preserved in full. For files that remain active, the archive contains the full original version, including removed helpers, imports, CSS rules, and test cases. These are reference snapshots, not a standalone runnable application.

`manifest.json` lists each file, its status in the active code, original size, and SHA-256 checksum. To restore a particular helper or style, compare its archived file with the active version and copy the relevant section. Restoring an entire file can overwrite later changes and revive dependencies on other retired modules.

Keep archived code out of active imports and retain the archive exclusion in `vite.config.ts`. The active source and built-site size reductions described in the cleanup audit exclude this archive; keeping the originals increases repository storage without increasing the website payload.
