'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const engine = require('../calculadora-oee/oee-engine.js');
const importer = require('../calculadora-oee/oee-import.js');

function almostEqual(actual, expected, epsilon = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `esperado ${expected}, obtido ${actual}`
  );
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let k = 0; k < 8; k += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipDeflate(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const raw = Buffer.from(file.data, 'utf8');
    const data = zlib.deflateRawSync(raw);
    const crc = crc32(raw);
    const local = Buffer.alloc(30 + name.length + data.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    name.copy(local, 30);
    data.copy(local, 30 + name.length);
    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralDir, end]);
}

describe('parseLocaleNumber extra', () => {
  it('trata milhar brasileiro sem casas decimais', () => {
    assert.equal(engine.parseLocaleNumber('1.800'), 1800);
    assert.equal(engine.parseLocaleNumber('850.50'), 850.5);
  });
});

describe('parser CSV', () => {
  it('lê ponto e vírgula, BOM e decimal brasileiro', () => {
    const csv = '\uFEFFturno;tempo_planejado_min;paradas_min;ciclo_ideal_seg;producao_total;refugo;custo_hora;turnos_mes\r\n' +
      'Turno A;480;47;12;1.800;90;850,50;44\r\n';
    const parsed = importer.parseCsv(csv, 'turnos.csv');
    assert.equal(parsed.ok, true);
    assert.equal(parsed.delimiter, ';');
    assert.equal(parsed.valid.length, 1);
    assert.equal(parsed.valid[0].result.values.totalUnits, 1800);
    almostEqual(parsed.valid[0].result.values.costPerHour, 850.5);
  });

  it('lê vírgula como delimitador e números internacionais', () => {
    const csv = 'shift,planned_minutes,downtime_min,ideal_cycle_seconds,total_units,scrap,cost_per_hour,shifts_per_month\n' +
      'A,480,47,12,1800,90,850.50,44\n';
    const parsed = importer.parseCsv(csv, 'shifts.csv');
    assert.equal(parsed.ok, true);
    assert.equal(parsed.delimiter, ',');
    almostEqual(parsed.valid[0].result.oee, engine.calculateOee(engine.EXAMPLE_INPUT).oee);
  });

  it('aceita cabeçalhos com acento, espaço e unidades boas', () => {
    const csv = 'Turno;Tempo Planejado Min;Paradas Min;Ciclo Ideal Seg;Produção Total;Unidades Boas;Custo Hora\n' +
      'Manhã;480;47;12;1800;1710;850\n';
    const parsed = importer.parseCsv(csv, 'acentos.csv');
    assert.equal(parsed.ok, true);
    assert.equal(parsed.valid[0].result.values.goodUnits, 1710);
    assert.equal(parsed.valid[0].result.values.scrapUnits, 90);
    assert.equal(parsed.valid[0].result.values.shiftsPerMonth, 22);
  });

  it('respeita aspas e delimitador dentro do campo', () => {
    const csv = 'turno;tempo_planejado_min;paradas_min;ciclo_ideal_seg;producao_total;refugo;custo_hora\n' +
      '"Turno; A";480;47;12;1800;90;850\n';
    const parsed = importer.parseCsv(csv, 'aspas.csv');
    assert.equal(parsed.ok, true);
    assert.equal(parsed.valid[0].label, 'Turno; A');
  });

  it('explica colunas mínimas ausentes', () => {
    const parsed = importer.parseCsv('turno;producao_total\nA;10\n', 'ruim.csv');
    assert.equal(parsed.ok, false);
    assert.match(parsed.error, /colunas mínimas/);
    assert.match(parsed.error, /tempo_planejado_min/);
  });

  it('ignora linha inválida e mantém as válidas', () => {
    const csv = importer.buildTemplateCsv() + 'Turno D;480;900;12;1800;90;850;44\r\n';
    const parsed = importer.parseCsv(csv, 'misto.csv');
    assert.equal(parsed.ok, true);
    assert.equal(parsed.valid.length, 3);
    assert.equal(parsed.ignored.length, 1);
    assert.match(parsed.ignored[0].reason, /paradas/i);
  });
});

describe('parser XLSX', () => {
  it('lê o modelo xlsx gerado no cliente', async () => {
    const bytes = importer.buildTemplateXlsx();
    const parsed = await importer.parseXlsx(bytes, 'modelo-oee-jbprocess.xlsx');
    assert.equal(parsed.ok, true);
    assert.equal(parsed.valid.length, 3);
    assert.equal(parsed.valid[0].label, 'Turno A');
    almostEqual(parsed.valid[0].result.oee, 0.7125);
  });

  it('lê xlsx compactado com shared strings', async () => {
    const shared = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="9" uniqueCount="9">' +
      '<si><t>turno</t></si><si><t>tempo_planejado_min</t></si><si><t>paradas_min</t></si>' +
      '<si><t>ciclo_ideal_seg</t></si><si><t>producao_total</t></si><si><t>refugo</t></si>' +
      '<si><t>custo_hora</t></si><si><t>turnos_mes</t></si><si><t>Turno A</t></si></sst>';
    const sheet = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c>' +
      '<c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>4</v></c><c r="F1" t="s"><v>5</v></c>' +
      '<c r="G1" t="s"><v>6</v></c><c r="H1" t="s"><v>7</v></c></row>' +
      '<row r="2"><c r="A2" t="s"><v>8</v></c><c r="B2"><v>480</v></c><c r="C2"><v>47</v></c>' +
      '<c r="D2"><v>12</v></c><c r="E2"><v>1800</v></c><c r="F2"><v>90</v></c>' +
      '<c r="G2"><v>850.5</v></c><c r="H2"><v>44</v></c></row>' +
      '</sheetData></worksheet>';
    const bytes = zipDeflate([
      { name: 'xl/sharedStrings.xml', data: shared },
      { name: 'xl/worksheets/sheet1.xml', data: sheet }
    ]);
    const parsed = await importer.parseXlsx(bytes, 'excel.xlsx');
    assert.equal(parsed.ok, true);
    assert.equal(parsed.valid[0].label, 'Turno A');
    almostEqual(parsed.valid[0].result.values.costPerHour, 850.5);
  });
});

describe('consolidação multi-turno', () => {
  it('não usa média simples de percentuais e soma as perdas', () => {
    const csv = 'turno;tempo_planejado_min;paradas_min;ciclo_ideal_seg;producao_total;refugo;custo_hora;turnos_mes\n' +
      'Curto;120;60;12;200;40;850;44\n' +
      'Longo;480;20;12;2100;50;850;44\n';
    const parsed = importer.parseCsv(csv, 'ponderado.csv');
    assert.equal(parsed.ok, true);
    assert.equal(parsed.valid.length, 2);

    const rows = parsed.valid;
    const sumPlanned = rows.reduce((sum, row) => sum + row.result.values.plannedMinutes, 0);
    const sumOperating = rows.reduce((sum, row) => sum + row.result.operatingMinutes, 0);
    const sumIdeal = rows.reduce((sum, row) => sum + (row.result.values.totalUnits * row.result.values.idealCycleSeconds) / 60, 0);
    const sumGood = rows.reduce((sum, row) => sum + row.result.values.goodUnits, 0);
    const sumTotal = rows.reduce((sum, row) => sum + row.result.values.totalUnits, 0);
    const sumCost = rows.reduce((sum, row) => sum + row.result.totalCostShift, 0);
    const simpleAvgOee = rows.reduce((sum, row) => sum + row.result.oee, 0) / rows.length;

    const consolidated = parsed.consolidated;
    assert.equal(consolidated.mode, 'consolidated');
    almostEqual(consolidated.availability, sumOperating / sumPlanned);
    almostEqual(consolidated.performance, sumIdeal / sumOperating);
    almostEqual(consolidated.quality, sumGood / sumTotal);
    almostEqual(consolidated.oee, consolidated.availability * consolidated.performance * consolidated.quality);
    almostEqual(consolidated.totalCostShift, sumCost);
    almostEqual(
      consolidated.losses.disponibilidade.costShift +
      consolidated.losses.performance.costShift +
      consolidated.losses.qualidade.costShift,
      sumCost
    );
    assert.ok(Math.abs(consolidated.oee - simpleAvgOee) > 0.01);
    assert.ok(consolidated.worstShift);
    const worstCost = Math.max(...rows.map((row) => row.result.totalCostShift));
    almostEqual(consolidated.worstShift.result.totalCostShift, worstCost);
  });
});
