'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../calculadora-oee/oee-engine.js');

function almostEqual(actual, expected, epsilon = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `esperado ${expected}, obtido ${actual}`
  );
}

describe('parseLocaleNumber', () => {
  it('aceita vírgula decimal e milhar no padrão pt-BR', () => {
    assert.equal(engine.parseLocaleNumber('12,5'), 12.5);
    assert.equal(engine.parseLocaleNumber('1.250,75'), 1250.75);
    assert.equal(engine.parseLocaleNumber('R$ 850,00'), 850);
    assert.equal(engine.parseLocaleNumber(480), 480);
  });

  it('rejeita texto inválido', () => {
    assert.ok(Number.isNaN(engine.parseLocaleNumber('')));
    assert.ok(Number.isNaN(engine.parseLocaleNumber('abc')));
    assert.ok(Number.isNaN(engine.parseLocaleNumber(null)));
  });
});

describe('exemplo industrial', () => {
  const result = engine.calculateOee(engine.EXAMPLE_INPUT);

  it('calcula disponibilidade, performance, qualidade e OEE', () => {
    assert.equal(result.ok, true);
    almostEqual(result.operatingMinutes, 433);
    almostEqual(result.availability, 433 / 480);
    almostEqual(result.performance, (12 * 1800) / (433 * 60));
    almostEqual(result.quality, 1710 / 1800);
    almostEqual(result.oee, result.availability * result.performance * result.quality);
    almostEqual(result.oee, result.identityOee);
    almostEqual(result.oee, 0.7125);
    assert.equal(engine.formatPercent(result.oee), '71,3%');
    almostEqual(result.piecesPerMinute, 5);
  });

  it('classifica o exemplo como competitivo', () => {
    assert.equal(result.band.id, 'competitivo');
    assert.match(result.bandNote, /Lean\/TPM/);
  });

  it('decompõe o custo das perdas e aponta Performance como gargalo', () => {
    const availabilityCost = (47 / 60) * 850;
    const performanceMinutes = 433 - (12 * 1800) / 60;
    const performanceCost = (performanceMinutes / 60) * 850;
    const qualityCost = ((12 * 90) / 3600) * 850;

    almostEqual(performanceMinutes, 73);
    almostEqual(result.losses.disponibilidade.costShift, availabilityCost, 1e-9);
    almostEqual(result.losses.performance.costShift, performanceCost, 1e-9);
    almostEqual(result.losses.qualidade.costShift, qualityCost, 1e-9);
    almostEqual(result.totalCostShift, availabilityCost + performanceCost + qualityCost, 1e-9);
    almostEqual(result.totalCostMonth, result.totalCostShift * 44, 1e-9);
    assert.equal(result.bottleneck.id, 'performance');
    assert.equal(result.recommendations.length, 3);
  });
});

describe('fórmulas e faixas', () => {
  it('reconhece OEE de classe mundial quando o turno é perfeito', () => {
    const result = engine.calculateOee({
      plannedMinutes: 480,
      downtimeMinutes: 0,
      idealCycleSeconds: 12,
      totalUnits: 2400,
      goodUnits: 2400,
      costPerHour: 500,
      shiftsPerMonth: 22
    });
    assert.equal(result.ok, true);
    almostEqual(result.availability, 1);
    almostEqual(result.performance, 1);
    almostEqual(result.quality, 1);
    almostEqual(result.oee, 1);
    almostEqual(result.totalCostShift, 0);
    assert.equal(result.band.id, 'classe-mundial');
  });

  it('classifica OEE crítico abaixo de 65%', () => {
    const result = engine.calculateOee({
      plannedMinutes: 480,
      downtimeMinutes: 120,
      idealCycleSeconds: 10,
      totalUnits: 1200,
      goodUnits: 1080,
      scrapUnits: 120,
      costPerHour: 400,
      shiftsPerMonth: 20
    });
    assert.equal(result.ok, true);
    assert.ok(result.oee < 0.65);
    assert.equal(result.band.id, 'critico');
  });

  it('mantém Performance acima de 100% e zera o custo desse pilar', () => {
    const result = engine.calculateOee({
      plannedMinutes: 100,
      downtimeMinutes: 0,
      idealCycleSeconds: 10,
      totalUnits: 700,
      goodUnits: 700,
      costPerHour: 600,
      shiftsPerMonth: 10
    });
    assert.equal(result.ok, true);
    assert.ok(result.performance > 1);
    assert.equal(result.performanceAboveIdeal, true);
    assert.match(result.performanceWarning, /descalibrado/);
    almostEqual(result.losses.performance.costShift, 0);
    almostEqual(result.oee, result.availability * result.performance * result.quality);
  });

  it('completa o refugo a partir das unidades boas', () => {
    const validation = engine.validateInputs({
      plannedMinutes: 480,
      downtimeMinutes: 10,
      idealCycleSeconds: 8,
      totalUnits: 1000,
      goodUnits: 970,
      costPerHour: 100,
      shiftsPerMonth: 20
    });
    assert.equal(validation.ok, true);
    assert.equal(validation.values.scrapUnits, 30);
  });

  it('completa as unidades boas a partir do refugo', () => {
    const result = engine.calculateOee({
      plannedMinutes: '480',
      downtimeMinutes: '0',
      idealCycleSeconds: '6',
      totalUnits: '500',
      scrapUnits: '25',
      costPerHour: '200,50',
      shiftsPerMonth: '22'
    });
    assert.equal(result.ok, true);
    assert.equal(result.values.goodUnits, 475);
    almostEqual(result.quality, 475 / 500);
  });
});

describe('validação', () => {
  const base = { ...engine.EXAMPLE_INPUT };

  it('impede unidades boas maiores que a produção total', () => {
    const result = engine.calculateOee({ ...base, goodUnits: 1900, scrapUnits: 0 });
    assert.equal(result.ok, false);
    assert.match(result.errors.goodUnits, /maiores que a produção total/);
  });

  it('não exige soma quando as unidades boas já ultrapassam o total', () => {
    const result = engine.calculateOee({ ...base, goodUnits: 2000, scrapUnits: 90 });
    assert.equal(result.ok, false);
    assert.match(result.errors.goodUnits, /maiores que a produção total/);
    assert.equal(result.errors.scrapUnits, '');
  });

  it('impede paradas maiores que o tempo planejado', () => {
    const result = engine.calculateOee({ ...base, downtimeMinutes: 500 });
    assert.equal(result.ok, false);
    assert.match(result.errors.downtimeMinutes, /maiores que o tempo planejado/);
  });

  it('impede turno totalmente parado', () => {
    const result = engine.calculateOee({ ...base, downtimeMinutes: 480 });
    assert.equal(result.ok, false);
    assert.match(result.errors.downtimeMinutes, /todo o turno/);
  });

  it('rejeita ciclo, produção e turnos inválidos', () => {
    assert.equal(engine.calculateOee({ ...base, idealCycleSeconds: 0 }).ok, false);
    assert.equal(engine.calculateOee({ ...base, totalUnits: 0 }).ok, false);
    assert.equal(engine.calculateOee({ ...base, shiftsPerMonth: 0 }).ok, false);
    assert.equal(engine.calculateOee({ ...base, costPerHour: -1 }).ok, false);
    assert.equal(engine.calculateOee({ ...base, plannedMinutes: '' }).ok, false);
  });

  it('aceita custo zero para calcular só o OEE', () => {
    const result = engine.calculateOee({ ...base, costPerHour: 0 });
    assert.equal(result.ok, true);
    almostEqual(result.totalCostShift, 0);
    almostEqual(result.oee, engine.calculateOee(base).oee);
  });
});

describe('diagnóstico e formatação', () => {
  it('formata percentual e moeda em pt-BR', () => {
    assert.equal(engine.formatPercent(0.7125), '71,3%');
    assert.match(engine.formatBRL(1955), /R\$\s*1\.955,00/);
  });

  it('gera texto de diagnóstico com gargalo e recomendações', () => {
    const result = engine.calculateOee(engine.EXAMPLE_INPUT);
    const text = engine.buildDiagnosisText(result);
    assert.match(text, /Diagnóstico de OEE/);
    assert.match(text, /Maior gargalo: Performance/);
    assert.match(text, /Recomendações práticas/);
    assert.match(text, /jbprocesstech.com.br\/calculadora-oee/);
    assert.match(text, /Lean\/TPM/);
  });

  it('escolhe o pilar de maior custo como gargalo', () => {
    const availabilityHeavy = engine.calculateOee({
      plannedMinutes: 480,
      downtimeMinutes: 180,
      idealCycleSeconds: 10,
      totalUnits: 1700,
      goodUnits: 1680,
      costPerHour: 300,
      shiftsPerMonth: 20
    });
    assert.equal(availabilityHeavy.bottleneck.id, 'disponibilidade');

    const qualityHeavy = engine.calculateOee({
      plannedMinutes: 480,
      downtimeMinutes: 5,
      idealCycleSeconds: 10,
      totalUnits: 2800,
      goodUnits: 2100,
      costPerHour: 300,
      shiftsPerMonth: 20
    });
    assert.equal(qualityHeavy.bottleneck.id, 'qualidade');
  });
});
