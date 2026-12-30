'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const required = [
  'index.html',
  'calculadora-oee/index.html',
  'calculadora-oee/oee-engine.js',
  'calculadora-oee/oee-import.js',
  'calculadora-oee/calculadora-oee.js',
  'calculadora-oee/calculadora-oee.css',
  'calculadora-oee/og-calculadora-oee.png',
  'diagnostico-5s/index.html',
  'diagnostico-5s/five-s-engine.js',
  'diagnostico-5s/diagnostico-5s.js',
  'diagnostico-5s/diagnostico-5s.css',
  'diagnostico-5s/og-diagnostico-5s.png',
  'livro-gestao-indicadores-premium.webp',
  'livro-5s-excelencia-operacional-capa.webp',
  'ebooks/index.html',
  'ebooks/5s/og-5s.png',
  'ebooks/excelencia-operacional-integrada/og-excelencia-operacional.png',
  'ebooks/just-in-time/og-just-in-time.png',
  'ebooks/kaizen/og-kaizen.png',
  'ebooks/kpis/og-kpis.png',
  'ebooks/lean-manufacturing/og-lean-manufacturing.png',
  'ebooks/six-sigma/og-six-sigma.png',
  'sitemap.xml',
  'robots.txt',
  'CNAME'
];

let failed = false;

for (const relative of required) {
  const file = path.join(root, relative);
  if (!fs.existsSync(file)) {
    failed = true;
    process.stderr.write(`arquivo ausente: ${relative}\n`);
    continue;
  }
  const stat = fs.statSync(file);
  if (!stat.size) {
    failed = true;
    process.stderr.write(`arquivo vazio: ${relative}\n`);
  } else {
    process.stdout.write(`ok  ${relative}\n`);
  }
}

const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
if (!sitemap.includes('https://jbprocesstech.com.br/calculadora-oee/')) {
  failed = true;
  process.stderr.write('sitemap.xml não inclui /calculadora-oee/\n');
}
if (!sitemap.includes('https://jbprocesstech.com.br/diagnostico-5s/')) {
  failed = true;
  process.stderr.write('sitemap.xml não inclui /diagnostico-5s/\n');
}

const page = fs.readFileSync(path.join(root, 'calculadora-oee/index.html'), 'utf8');
if (!page.includes('oee-engine.js') || !page.includes('oee-import.js') || !page.includes('calculadora-oee.js')) {
  failed = true;
  process.stderr.write('a página da calculadora não referencia os scripts locais\n');
}
if (page.includes('whatsapp-float')) {
  failed = true;
  process.stderr.write('a página da calculadora ainda inclui o botão flutuante do WhatsApp\n');
}

const diagnosticPage = fs.readFileSync(path.join(root, 'diagnostico-5s/index.html'), 'utf8');
if (!diagnosticPage.includes('five-s-engine.js') || !diagnosticPage.includes('diagnostico-5s.js')) {
  failed = true;
  process.stderr.write('a página do diagnóstico 5S não referencia os scripts locais\n');
}
if (diagnosticPage.includes('whatsapp-float')) {
  failed = true;
  process.stderr.write('a página do diagnóstico 5S ainda inclui o botão flutuante do WhatsApp\n');
}

if (failed) {
  process.exit(1);
}

process.stdout.write('Build estático validado. O GitHub Pages publica estes arquivos diretamente.\n');
