// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import globals from 'globals';

/**
 * Architecture boundaries (ADR-0002). Each entry lists the workspace packages a layer must NOT
 * import. pnpm strict resolution is the second line of defence (undeclared deps don't resolve).
 */
const pkg = (name) => `@remote-cockpit/${name}`;
const ADAPTERS = ['simbridge', 'simconnect', 'vatsim', 'infrastructure'].map(pkg);
const DELIVERY = ['api', 'web', 'ui'].map(pkg);
const PURE_CONTEXTS = ['checklist', 'performance', 'maps'].map(pkg);

/** @type {Record<string, string[]>} */
const FORBIDDEN = {
  'packages/shared': [
    pkg('domain'),
    pkg('application'),
    ...PURE_CONTEXTS,
    ...ADAPTERS,
    ...DELIVERY,
  ],
  'packages/domain': [pkg('application'), ...PURE_CONTEXTS, ...ADAPTERS, ...DELIVERY],
  'packages/checklist': [
    pkg('application'),
    pkg('performance'),
    pkg('maps'),
    ...ADAPTERS,
    ...DELIVERY,
  ],
  'packages/performance': [
    pkg('application'),
    pkg('checklist'),
    pkg('maps'),
    ...ADAPTERS,
    ...DELIVERY,
  ],
  'packages/maps': [
    pkg('application'),
    pkg('checklist'),
    pkg('performance'),
    ...ADAPTERS,
    ...DELIVERY,
  ],
  'packages/application': [...ADAPTERS, ...DELIVERY],
  // The composite provider in simbridge composes the SimConnect transport (ADR-0003).
  'packages/simbridge': [
    ...ADAPTERS.filter((a) => a !== pkg('simbridge') && a !== pkg('simconnect')),
    ...DELIVERY,
  ],
  'packages/simconnect': [...ADAPTERS.filter((a) => a !== pkg('simconnect')), ...DELIVERY],
  'packages/vatsim': [...ADAPTERS.filter((a) => a !== pkg('vatsim')), ...DELIVERY],
  'packages/infrastructure': [...ADAPTERS.filter((a) => a !== pkg('infrastructure')), ...DELIVERY],
  'packages/ui': [pkg('application'), ...ADAPTERS, pkg('api'), pkg('web')],
  'apps/api': [pkg('web'), pkg('ui')],
  'apps/web': [pkg('application'), ...ADAPTERS, pkg('api')],
};

const boundaryConfigs = Object.entries(FORBIDDEN).map(([dir, forbidden]) => ({
  files: [`${dir}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: forbidden.flatMap((name) => [name, `${name}/*`]),
            message:
              'Architecture boundary violation (see docs/adr/0002-clean-architecture-layering.md).',
          },
          // Map providers are adapters: only the API composition root may use them.
          ...(dir === 'apps/api' || dir === 'packages/maps'
            ? []
            : [
                {
                  group: [`${pkg('maps')}/providers`],
                  message: 'Map providers are adapters; only apps/api may import them.',
                },
              ]),
        ],
      },
    ],
  },
}));

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/playwright-report/**',
      '**/test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': 'allow-with-description' },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['**/*.tsx'],
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', '**/e2e/**', '**/testing/**'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    // Tooling files are outside any tsconfig: lint them without type information.
    files: [
      '**/*.{js,mjs,cjs}',
      '**/vitest.config.ts',
      '**/vite.config.ts',
      '**/playwright.config.ts',
      'apps/web/e2e/**',
    ],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      ...tseslint.configs.disableTypeChecked.languageOptions,
      globals: globals.node,
    },
  },
  ...boundaryConfigs,
);
