/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'packages-no-app',
      comment: 'Os pacotes são compartilhados entre apps: não podem depender de nenhum deles.',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: '^(src|apps)/' },
    },
    {
      name: 'apps-are-independent',
      comment: 'O Planner e o Leitor Musical só se encontram nos pacotes.',
      severity: 'error',
      from: { path: '^apps/' },
      to: { path: '^src/' },
    },
    {
      name: 'planner-no-other-apps',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^apps/' },
    },
    {
      name: 'ui-package-is-base',
      comment: 'O pacote visual é a base dos outros: não conhece partituras nem ferramentas.',
      severity: 'error',
      from: { path: '^packages/ui' },
      to: { path: '^packages/(?!ui/)' },
    },
    {
      name: 'reader-and-tools-are-independent',
      comment: 'Leitor e ferramentas se encontram no app, não um dentro do outro.',
      severity: 'error',
      from: { path: '^packages/(reader|tools)/' },
      to: { path: '^packages/(?!$1/|ui/)' },
    },
    {
      name: 'reader-format-is-pure',
      comment: 'O formato de anotação é usado pelo domínio: sem geometria, DOM ou React.',
      severity: 'error',
      from: { path: '^packages/reader/src/format' },
      to: { path: '^packages/reader/src/(?!format)|react' },
    },
    {
      name: 'domain-no-outer-layers',
      severity: 'error',
      from: { path: '^src/domain' },
      to: { path: '^src/(application|infrastructure|ui)' },
    },
    {
      name: 'application-no-infra-or-ui',
      severity: 'error',
      from: { path: '^src/application' },
      to: { path: '^src/(infrastructure|ui)' },
    },
    {
      name: 'infrastructure-no-ui',
      severity: 'error',
      from: { path: '^src/infrastructure' },
      to: { path: '^src/ui' },
    },
    {
      name: 'ui-no-infrastructure',
      severity: 'error',
      from: { path: '^src/ui' },
      to: { path: '^src/infrastructure' },
    },
    {
      name: 'supabase-only-in-infrastructure',
      severity: 'error',
      from: {
        path: '^src',
        pathNot: '^src/infrastructure',
      },
      to: {
        dependencyTypes: ['npm'],
        path: '@supabase',
      },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    exclude: { path: '^apps/[^/]+/(dist|android)/' },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: 'tsconfig.app.json',
    },
  },
};
