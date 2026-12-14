const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'supabase/functions/**', '.expo/*', 'scripts/functionsConfig.js'] },
  { rules: { 'import/no-named-as-default-member': 'off' } },
  {
    files: ['**/__tests__/**', 'src/test/**'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
]);
