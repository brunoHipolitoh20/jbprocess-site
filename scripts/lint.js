'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const jsFiles = [
  'calculadora-oee/oee-engine.js',
  'calculadora-oee/oee-import.js',
  'calculadora-oee/calculadora-oee.js',
  'diagnostico-5s/five-s-engine.js',
  'diagnostico-5s/diagnostico-5s.js',
  'scripts/lint.js',
  'scripts/build.js',
  'tests/oee-engine.test.js',
  'tests/oee-import.test.js',
  'tests/five-s-engine.test.js'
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
      'Imprimir / Salvar PDF',
      'Baixar modelo (.csv)',
      'Leitura 100% no navegador',
      'oee-import.js'
    ]
  },
  {
    file: 'diagnostico-5s/index.html',
    required: [
      'lang="pt-BR"',
      '<title>Diagnóstico de Maturidade 5S | JB Process &amp; Tech</title>',
      'name="description"',
      'property="og:title"',
      'property="og:description"',
      'property="og:image"',
      'rel="canonical"',
      'id="fiveSForm"',
      'Carregar exemplo ilustrativo',
      'Copiar resumo do diagnóstico',
      'Imprimir / Salvar PDF',
      'five-s-engine.js',
      'href="/calculadora-oee/"'
    ]
  },
  {
    file: 'index.html',
    required: [
      'href="/calculadora-oee/"',
      'Calculadora OEE',
      'href="/diagnostico-5s/"',
      'Diagnóstico 5S'
    ]
  },
  {
    file: 'ebooks/index.html',
    required: [
      'href="/"',
      'href="/calculadora-oee/"',
      'href="/diagnostico-5s/"',
      'href="/ebooks/"',
      'Solicitar diagnóstico',
      'aria-current="page"'
    ]
  },
  {
    file: 'calculadora-oee/index.html',
    required: [
      'href="/diagnostico-5s/"',
      'Diagnóstico 5S'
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

const calculatorHtml = fs.readFileSync(path.join(root, 'calculadora-oee/index.html'), 'utf8');
const calculatorJs = fs.readFileSync(path.join(root, 'calculadora-oee/calculadora-oee.js'), 'utf8');
const calculatorCss = fs.readFileSync(path.join(root, 'calculadora-oee/calculadora-oee.css'), 'utf8');
if (calculatorHtml.includes('whatsapp-float') || calculatorJs.includes('whatsapp-float') || calculatorCss.includes('whatsapp-float')) {
  failed = true;
  process.stderr.write('a calculadora ainda contém o botão flutuante do WhatsApp\n');
}
if (!fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes('whatsapp-float')) {
  failed = true;
  process.stderr.write('a home deveria manter o botão flutuante do WhatsApp\n');
}

const calculatorRequired = [
  '/livro-gestao-indicadores-premium.webp',
  '/livro-5s-excelencia-operacional-capa.webp',
  'Gestão de Indicadores',
  '5S – A Base da Excelência Operacional',
  'https://loja.uiclap.com/titulo/ua200218',
  'https://www.amazon.com.br/dp/6502286321',
  'https://loja.uiclap.com/titulo/ua236398',
  'https://www.amazon.com/dp/6502587976',
  'https://planner.ind.br',
  'https://lean.ind.br',
  'Lean Analysis Platform'
];
for (const snippet of calculatorRequired) {
  if (!calculatorHtml.includes(snippet)) {
    failed = true;
    process.stderr.write(`faltando em calculadora-oee/index.html: ${snippet}\n`);
  }
}
if (calculatorHtml.includes('Diagnóstico de Processos') || calculatorHtml.includes('livro-gestao-indicadores-capa.webp')) {
  failed = true;
  process.stderr.write('a calculadora ainda referencia o card de consultoria ou a capa WebP truncada\n');
}

const diagnosticHtml = fs.readFileSync(path.join(root, 'diagnostico-5s/index.html'), 'utf8');
const diagnosticJs = fs.readFileSync(path.join(root, 'diagnostico-5s/diagnostico-5s.js'), 'utf8');
const diagnosticCss = fs.readFileSync(path.join(root, 'diagnostico-5s/diagnostico-5s.css'), 'utf8');
if (diagnosticHtml.includes('whatsapp-float') || diagnosticJs.includes('whatsapp-float') || diagnosticCss.includes('whatsapp-float')) {
  failed = true;
  process.stderr.write('o diagnóstico 5S ainda contém o botão flutuante do WhatsApp\n');
}

const diagnosticRequired = [
  '/livro-gestao-indicadores-premium.webp',
  '/livro-5s-excelencia-operacional-capa.webp',
  'Gestão de Indicadores',
  '5S – A Base da Excelência Operacional',
  'https://loja.uiclap.com/titulo/ua200218',
  'https://www.amazon.com.br/dp/6502286321',
  'https://loja.uiclap.com/titulo/ua236398',
  'https://www.amazon.com/dp/6502587976',
  'https://planner.ind.br',
  'https://lean.ind.br',
  'Lean Analysis Platform',
  'id="radarChart"'
];
for (const snippet of diagnosticRequired) {
  if (!diagnosticHtml.includes(snippet)) {
    failed = true;
    process.stderr.write(`faltando em diagnostico-5s/index.html: ${snippet}\n`);
  }
}
if (diagnosticHtml.includes('livro-gestao-indicadores-capa.webp')) {
  failed = true;
  process.stderr.write('o diagnóstico 5S ainda referencia a capa WebP truncada\n');
}

const ebooksCss = fs.readFileSync(path.join(root, 'site-pages.css'), 'utf8');
if (!ebooksCss.includes('object-fit:contain') && !ebooksCss.includes('object-fit: contain')) {
  failed = true;
  process.stderr.write('site-pages.css precisa exibir as capas dos e-books sem recorte\n');
}

if (failed) {
  process.exit(1);
}

process.stdout.write('Lint concluído sem erros.\n');
