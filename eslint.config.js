import js from '@eslint/js';
import globals from 'globals';
import ganchosReact from 'eslint-plugin-react-hooks';
import ts from 'typescript-eslint';

const prohibir = (...patrones) => ({
  'no-restricted-imports': ['error', { patterns: patrones.map(([group, message]) => ({ group, message })) }],
});
const externas = ['fastify', '@fastify/*', 'fastify-*', 'kysely', 'pg'];

export default ts.config(
  { ignores: ['**/node_modules/', '**/dist/', '**/coverage/', '**/playwright-report/', '**/test-results/'] },
  js.configs.recommended,
  ts.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-console': ['error', { allow: ['error'] }],
      eqeqeq: 'error',
    },
  },
  {
    files: ['backend/src/dominio/**'],
    rules: prohibir([
      [...externas, '**/aplicacion/**', '**/infraestructura/**', '**/api/**'],
      'El dominio no depende de otras capas.',
    ]),
  },
  {
    files: ['backend/src/aplicacion/**'],
    rules: prohibir([
      [...externas, '**/infraestructura/**', '**/api/**'],
      'Un caso de uso usa puertos, no implementaciones.',
    ]),
  },
  {
    files: ['backend/src/infraestructura/**'],
    rules: prohibir([['**/api/**'], 'La infraestructura no conoce la API.']),
  },
  {
    files: ['backend/src/api/**'],
    rules: prohibir([['**/infraestructura/**', 'kysely', 'pg'], 'Una ruta llama casos de uso, no repositorios.']),
  },
  {
    files: ['backend/src/{dominio,aplicacion}/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Usa reloj.ahora().' },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: 'Usa reloj.ahora().',
        },
      ],
    },
  },
  {
    // Un `await` olvidado en el servidor o en una prueba esconde el fallo. Necesita los tipos.
    files: ['backend/**/*.ts', 'e2e/**/*.ts'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
  { files: ['backend/src/herramientas/**'], rules: { 'no-console': 'off' } },
  {
    files: ['frontend/**'],
    plugins: { 'react-hooks': ganchosReact },
    languageOptions: { globals: globals.browser },
    rules: ganchosReact.configs.recommended.rules,
  },
);
