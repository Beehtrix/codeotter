// Test-file detection: a path is a test only when a test directory, test file name or test class name says so.
// `src/latest.ts` and `src/inspector.ts` are not tests, so blast radius counts and Smart Context callers stay right.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isTestFile } from "../core/test-files.ts";
import { blastRadius } from "../core/diff.ts";
import { computeBlastRadius } from "../tui/codeotter.ts";

test("test files: directory, file name and class name decide; substrings do not", () => {
  const tests = [
    "test/util.test.ts",
    "tests/test_api.py",
    "src/__tests__/Button.tsx",
    "src/util.spec.ts",
    "spec/models/user_spec.rb",
    "pkg/server_test.go",
    "src/test/java/com/acme/FooTest.java",
    "Acme.Tests/BarTests.cs",
    "test_utils.py",
    "web/src/App.test.tsx",
  ];
  const notTests = [
    "src/latest.ts",
    "src/inspector.js",
    "core/contest.ts",
    "lib/special-offers.ts",
    "docs/specification.md",
    "src/attestation.ts",
    "src/fastest-path.ts",
    "src/respect.ts",
    "src/Latest.ts",
    "testdata/input.json",
  ];
  for (const path of tests) assert.equal(isTestFile(path), true, path);
  for (const path of notTests) assert.equal(isTestFile(path), false, path);

  const changed = (path: string) => [{ path, additions: 3, deletions: 1 }];
  assert.equal(blastRadius(changed("src/latest.ts")).testFiles, 0);
  assert.equal(blastRadius(changed("src/latest.test.ts")).testFiles, 1);
  assert.equal(computeBlastRadius(changed("src/latest.ts")).testFiles, 0);
  assert.equal(computeBlastRadius(changed("src/latest.test.ts")).testFiles, 1);
});
