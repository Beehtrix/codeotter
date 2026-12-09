// Whether a changed file is a test, from its path alone. No imports on purpose: the CLI uses this and must not load
// core/diff.ts, whose imports run git when they load.
const TEST_DIR = /(^|\/)(__tests__|tests?|specs?)\//i;
const TEST_NAME = /(^|\/)test_[^/]*$|[._-](test|spec)s?\.[^/]+$/i;
const TEST_CLASS = /[a-z0-9](Test|Tests|Spec)\.[^/]+$/;

export const isTestFile = (path: string): boolean =>
  TEST_DIR.test(path) || TEST_NAME.test(path) || TEST_CLASS.test(path);
