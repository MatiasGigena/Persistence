import tseslint from 'typescript-eslint';

const ONE_COPY = ['isRecord', 'errorMessage', 'errorCode', 'cutBytes'];
const ONE_COPY_RULES = ONE_COPY.map((name) => ({
  selector: `:matches(FunctionDeclaration[id.name='${name}'], VariableDeclarator[id.name='${name}'])`,
  message: `Import ${name} from src/protocol/util.ts instead of defining a copy.`,
}));

// `any` is banned everywhere, written or inferred: use precise types or `unknown` and narrow.
export default tseslint.config(
  // .agents/ holds locally installed agent skills.
  { ignores: ['node_modules/', '.agents/'] },
  // No eslint-disable comments: a rule that is wrong for the code is changed here, not silenced inline.
  { linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' } },
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.base],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/no-unsafe-function-type': 'error',
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true, 'ts-check': false }],
      '@typescript-eslint/consistent-type-imports': 'error',
      // The shared narrowers live once, in src/protocol/util.ts.
      'no-restricted-syntax': ['error', ...ONE_COPY_RULES, {
        selector: "CallExpression[callee.property.name='listen']",
        message: 'A new listener: loopback or a 0600 Unix socket only, behind auth (docs/protocol.md#authentication).',
      }],
      'no-restricted-imports': ['error', { paths: [{
        name: '@earendil-works/pi-durable/env/node',
        message: 'Tools run through GuardedEnv (src/runtime/guard.ts), never a bare NodeExecutionEnv.',
      }] }],
    },
  },
  { files: ['src/protocol/util.ts'], rules: { 'no-restricted-syntax': 'off' } },
  // The audited listeners: the 0600 Unix socket, the loopback WebSocket server and the browser's loopback proxy.
  { files: ['src/server/transport-unix.ts', 'src/server/transport-ws.ts', 'src/tools/browser.ts', 'test/**'],
    rules: { 'no-restricted-syntax': ['error', ...ONE_COPY_RULES] } },
  // GuardedEnv itself, and openInstance's 'unguarded' path that only tests take.
  { files: ['src/runtime/guard.ts', 'src/runtime/runtime.ts', 'test/**'], rules: { 'no-restricted-imports': 'off' } },
  // Shared with the browser: no Node built-ins, no pi-durable.
  { files: ['src/protocol/**/*.ts', 'src/ui/text.ts'], rules: { 'no-restricted-imports': ['error', { patterns: [
    { group: ['node:*'], message: 'src/protocol/ and src/ui/text.ts are served to the browser: no Node built-ins.' },
    { group: ['@earendil-works/*'], message: 'src/protocol/ and src/ui/text.ts are served to the browser: no Pi packages.' },
  ] }] } },
  // The UI renders a UiSession; it never reaches into pi-durable.
  { files: ['src/ui/**/*.ts'], ignores: ['src/ui/text.ts'], rules: { 'no-restricted-imports': ['error', { patterns: [
    { group: ['@earendil-works/pi-durable', '@earendil-works/pi-durable/*'], message: 'src/ui/ renders a UiSession; it never imports pi-durable.' },
  ] }] } },
  // The service worker has its own WebWorker project; src/web/tsconfig.json (DOM) excludes it.
  { files: ['src/web/sw.ts', 'src/web/sw/*.ts'], languageOptions: { parserOptions: { projectService: false, project: './src/web/sw/tsconfig.json', tsconfigRootDir: import.meta.dirname } } },
);
