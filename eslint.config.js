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

/**
 * Theme enforcement (ADR-0009): colours exist only in `packages/ui/src/theme`. Everything else uses
 * Fluent `tokens`, `aviationVars`, or `useThemeColors()` for canvas/map code, so every element
 * follows the user's theme and inherits its contrast guarantees.
 */
/** Hex colours and CSS colour functions anywhere in a string. */
const COLOR_IN_STRING = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;
/** Style properties whose value is a colour; a bare keyword there (`'red'`) is a colour literal. */
const COLOR_PROPERTY =
  /^(?:color|background|backgroundColor|borderColor|outlineColor|fill|stroke|caretColor|accentColor)$/;
const ALLOWED_KEYWORDS = new Set([
  'transparent',
  'inherit',
  'currentColor',
  'none',
  'initial',
  'unset',
]);

/** Local rule: no colour literals outside the theme package. */
const noColorLiterals = {
  meta: {
    type: 'problem',
    messages: {
      literal:
        'Colour literal "{{value}}": use theme tokens (Fluent `tokens`, `aviationVars`, or `useThemeColors()` for canvas/map code). See ADR-0009.',
    },
    schema: [],
  },
  create(context) {
    const check = (node, text) => {
      const match = COLOR_IN_STRING.exec(text);
      if (match) context.report({ node, messageId: 'literal', data: { value: match[0] } });
    };
    return {
      Literal(node) {
        if (typeof node.value !== 'string') return;
        check(node, node.value);
        const parent = node.parent;
        const key = parent?.type === 'Property' && parent.value === node ? parent.key : null;
        const keyName =
          key?.type === 'Identifier' ? key.name : key?.type === 'Literal' ? key.value : null;
        if (
          typeof keyName === 'string' &&
          COLOR_PROPERTY.test(keyName) &&
          /^[a-z]+$/i.test(node.value) &&
          !ALLOWED_KEYWORDS.has(node.value)
        ) {
          context.report({ node, messageId: 'literal', data: { value: node.value } });
        }
      },
      TemplateElement(node) {
        check(node, node.value.raw);
      },
    };
  },
};

const themeEnforcement = {
  files: ['apps/web/src/**/*.{ts,tsx}', 'packages/ui/src/**/*.{ts,tsx}'],
  ignores: ['packages/ui/src/theme/**', '**/*.test.{ts,tsx}'],
  plugins: { theme: { rules: { 'no-color-literals': noColorLiterals } } },
  rules: { 'theme/no-color-literals': 'error' },
};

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
  themeEnforcement,
  ...boundaryConfigs,
);
