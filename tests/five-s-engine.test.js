'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../diagnostico-5s/five-s-engine.js');

function almostEqual(actual, expected, epsilon = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `esperado ${expected}, obtido ${actual}`
  );
}

function answersWith(score) {
  const answers = {};
  engine.QUESTIONS.forEach((question) => {
    answers[question.id] = score;
  });
  return answers;
}

function answersFromMap(overrides) {
  return Object.assign(answersWith(4), overrides);
}

describe('catálogo do diagnóstico', () => {
  it('tem 25 perguntas, 5 por senso, na escala 0–4', () => {
    assert.equal(engine.QUESTIONS.length, 25);
    assert.equal(engine.SCORE_SCALE.length, 5);
    engine.SENSOS.forEach((senso) => {
      const items = engine.QUESTIONS.filter((question) => question.senso === senso.id);
      assert.equal(items.length, 5);
    });
    engine.QUESTIONS.forEach((question, index) => {
      assert.equal(question.number, index + 1);
      assert.ok(question.title);
      assert.ok(question.criterion);
      assert.ok(question.action);
    });
  });
});

describe('classifyMaturity', () => {
  it('aplica os cinco níveis nos limiares', () => {
    assert.equal(engine.classifyMaturity(0).id, 'critico');
    assert.equal(engine.classifyMaturity(0.399).id, 'critico');
    assert.equal(engine.classifyMaturity(0.4).id, 'inicial');
    assert.equal(engine.classifyMaturity(0.549).id, 'inicial');
    assert.equal(engine.classifyMaturity(0.55).id, 'consolidacao');
    assert.equal(engine.classifyMaturity(0.699).id, 'consolidacao');
    assert.equal(engine.classifyMaturity(0.7).id, 'estruturado');
    assert.equal(engine.classifyMaturity(0.849).id, 'estruturado');
    assert.equal(engine.classifyMaturity(0.85).id, 'excelencia');
    assert.equal(engine.classifyMaturity(1).id, 'excelencia');
  });
});

describe('calculateDiagnosis', () => {
  it('rejeita diagnóstico incompleto', () => {
    const result = engine.calculateDiagnosis({ 'seiri-1': 3 });
    assert.equal(result.ok, false);
    assert.equal(result.answered, 1);
    assert.equal(result.missing.length, 24);
  });

  it('calcula 0% quando todas as notas são 0', () => {
    const result = engine.calculateDiagnosis(answersWith(0));
    assert.equal(result.ok, true);
    assert.equal(result.sum, 0);
    assert.equal(result.max, 100);
    almostEqual(result.ratio, 0);
    assert.equal(result.percentLabel, '0,0%');
    assert.equal(result.level.id, 'critico');
    result.sensos.forEach((senso) => {
      almostEqual(senso.ratio, 0);
    });
  });

  it('calcula 100% quando todas as notas são 4', () => {
    const result = engine.calculateDiagnosis(answersWith(4));
    assert.equal(result.ok, true);
    assert.equal(result.sum, 100);
    almostEqual(result.ratio, 1);
    assert.equal(result.percentLabel, '100,0%');
    assert.equal(result.level.id, 'excelencia');
    result.sensos.forEach((senso) => {
      almostEqual(senso.ratio, 1);
      assert.equal(senso.level.id, 'excelencia');
    });
  });

  it('calcula pontuação geral e por senso no exemplo ilustrativo', () => {
    const result = engine.calculateDiagnosis(engine.EXAMPLE_ANSWERS);
    assert.equal(result.ok, true);
    assert.equal(result.sum, 58);
    almostEqual(result.ratio, 0.58);
    assert.equal(result.percentLabel, '58,0%');
    assert.equal(result.level.id, 'consolidacao');

    const byId = Object.fromEntries(result.sensos.map((senso) => [senso.id, senso]));
    almostEqual(byId.seiri.ratio, 15 / 20);
    almostEqual(byId.seiton.ratio, 15 / 20);
    almostEqual(byId.seiso.ratio, 10 / 20);
    almostEqual(byId.seiketsu.ratio, 10 / 20);
    almostEqual(byId.shitsuke.ratio, 8 / 20);
    assert.equal(byId.seiri.percentLabel, '75,0%');
    assert.equal(byId.shitsuke.percentLabel, '40,0%');
    assert.equal(result.weakestSenso.id, 'shitsuke');
  });

  it('escolhe as 3 ações pelos itens mais fracos, com desempate por senso e número', () => {
    const result = engine.calculateDiagnosis(engine.EXAMPLE_ANSWERS);
    assert.equal(result.priorities.length, 3);
    assert.deepEqual(
      result.priorities.map((item) => item.id),
      ['shitsuke-2', 'shitsuke-4', 'seiso-3']
    );
    assert.equal(result.priorities[0].score, 1);
    assert.match(result.priorities[0].action, /auditoria anterior/);
  });

  it('em empate de nota, prioriza o senso com menor pontuação', () => {
    const answers = answersFromMap({
      'seiri-1': 2,
      'seiton-1': 2,
      'seiso-1': 2,
      'shitsuke-1': 1,
      'shitsuke-2': 1,
      'shitsuke-3': 1,
      'shitsuke-4': 1,
      'shitsuke-5': 1
    });
    const result = engine.calculateDiagnosis(answers);
    assert.equal(result.ok, true);
    assert.deepEqual(
      result.priorities.map((item) => item.id),
      ['shitsuke-1', 'shitsuke-2', 'shitsuke-3']
    );
  });

  it('quando tudo está sustentado, devolve 3 ações de sustentação', () => {
    const result = engine.calculateDiagnosis(answersWith(4));
    assert.equal(result.priorities.length, 3);
    result.priorities.forEach((item) => {
      assert.equal(item.sustainment, true);
      assert.match(item.action, /Mantenha/);
    });
  });
});

describe('buildSummaryText', () => {
  it('monta o resumo em português com URL, nível e ações', () => {
    const result = engine.calculateDiagnosis(engine.EXAMPLE_ANSWERS);
    const text = engine.buildSummaryText(result);
    assert.match(text, /Diagnóstico de Maturidade 5S/);
    assert.match(text, /jbprocesstech.com.br\/diagnostico-5s/);
    assert.match(text, /58,0%/);
    assert.match(text, /Em consolidação/);
    assert.match(text, /Shitsuke/);
    assert.match(text, /3 ações prioritárias/);
  });
});
