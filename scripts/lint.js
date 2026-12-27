'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const jsFiles = [
  'calculadora-oee/oee-engine.js',
  'calculadora-oee/calculadora-oee.js',
  'scripts/lint.js',
  'scripts/build.js',
  'tests/oee-engine.test.js'
];

let failed = false;

for (const relative of jsFiles) {
  const file = path.join(root, relative);
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed = true;
    process.stderr.write(result.stderr || `Falha de sintaxe em ${relative}\n`);
  } else {
    process.stdout.write(`ok  ${relative}\n`);
  }
}

const htmlChecks = [
  {
    file: 'calculadora-oee/index.html',
    required: [
      'lang="pt-BR"',
      '<title>Calculadora de OEE + Custo das Perdas | JB Process &amp; Tech</title>',
      'name="description"',
      'property="og:title"',
      'property="og:description"',
      'property="og:image"',
      'rel="canonical"',
      'id="oeeForm"',
      'Carregar exemplo industrial',
      'Copiar resumo do diagnóstico',
      'Imprimir / Salvar PDF'
    ]
  },
  {
    file: 'index.html',
    required: [
      'href="/calculadora-oee/"',
      'Calculadora OEE'
    ]
  }
];

for (const check of htmlChecks) {
  const html = fs.readFileSync(path.join(root, check.file), 'utf8');
  for (const snippet of check.required) {
    if (!html.includes(snippet)) {
      failed = true;
      process.stderr.write(`faltando em ${check.file}: ${snippet}\n`);
    }
  }
  process.stdout.write(`ok  ${check.file}\n`);
}

if (failed) {
  process.exit(1);
}

process.stdout.write('Lint concluído sem erros.\n');
