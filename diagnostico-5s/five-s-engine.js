/**
 * Motor determinístico do Diagnóstico de Maturidade 5S.
 * Sem dependência de DOM: pode ser usado no navegador e nos testes Node.
 *
 * Base: Checklist de Auditoria 5S da JB Process & Tech
 *   25 itens (5 por senso), escala 0–4.
 *   Pontuação do senso = soma das notas / (itens × 4)
 *   Pontuação geral    = soma de todas as notas / (25 × 4)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FiveSEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_SCORE = 4;
  var ITEMS_PER_SENSO = 5;
  var TOTAL_ITEMS = 25;

  var SCORE_SCALE = [
    {
      value: 0,
      label: 'Não conforme',
      description: 'O critério não é atendido. O desvio é evidente e a prática ainda não existe na área.'
    },
    {
      value: 1,
      label: 'Inicial',
      description: 'Há tentativa pontual, mas a prática é irregular e depende de lembrete, cobrança ou mutirão.'
    },
    {
      value: 2,
      label: 'Parcial',
      description: 'A prática existe em parte da área ou do tempo, com falhas visíveis e recorrentes.'
    },
    {
      value: 3,
      label: 'Conforme',
      description: 'O critério é atendido na rotina atual. Restam oportunidades pontuais de melhoria.'
    },
    {
      value: 4,
      label: 'Sustentado',
      description: 'O padrão é cumprido de forma consistente, com evidência recente e disciplina da equipe.'
    }
  ];

  var SENSOS = [
    { id: 'seiri', order: 1, code: '1S', name: 'Seiri', meaning: 'Utilização' },
    { id: 'seiton', order: 2, code: '2S', name: 'Seiton', meaning: 'Ordenação' },
    { id: 'seiso', order: 3, code: '3S', name: 'Seiso', meaning: 'Limpeza' },
    { id: 'seiketsu', order: 4, code: '4S', name: 'Seiketsu', meaning: 'Padronização' },
    { id: 'shitsuke', order: 5, code: '5S', name: 'Shitsuke', meaning: 'Disciplina' }
  ];

  var LEVELS = [
    {
      id: 'critico',
      min: 0,
      maxExclusive: 0.4,
      label: 'Crítico',
      description: 'A condição da área depende de ações pontuais. Priorize os desvios que geram risco, perda de tempo e retrabalho.'
    },
    {
      id: 'inicial',
      min: 0.4,
      maxExclusive: 0.55,
      label: 'Inicial',
      description: 'Há primeiros avanços visíveis, mas a sustentação ainda é irregular e o padrão não se mantém sozinho.'
    },
    {
      id: 'consolidacao',
      min: 0.55,
      maxExclusive: 0.7,
      label: 'Em consolidação',
      description: 'Os sensos começam a aparecer na rotina, porém ainda há falhas frequentes e pouca evidência de padrão.'
    },
    {
      id: 'estruturado',
      min: 0.7,
      maxExclusive: 0.85,
      label: 'Estruturado',
      description: 'Há padrões definidos, responsáveis e alguma rotina de verificação. O próximo passo é fechar os desvios restantes.'
    },
    {
      id: 'excelencia',
      min: 0.85,
      maxExclusive: 1.01,
      label: 'Excelência',
      description: 'O padrão é sustentado pela rotina. A auditoria passa a servir para melhoria contínua, e não para campanha.'
    }
  ];

  var QUESTIONS = [
    {
      id: 'seiri-1',
      senso: 'seiri',
      number: 1,
      title: 'Somente o necessário na área',
      criterion: 'Materiais, ferramentas, peças e documentos presentes são necessários à operação atual da área.',
      action: 'Separe o que é necessário ao trabalho atual e retire da área o que não tem uso definido.'
    },
    {
      id: 'seiri-2',
      senso: 'seiri',
      number: 2,
      title: 'Desnecessários identificados',
      criterion: 'Itens sem uso, obsoletos, quebrados ou em excesso estão identificados e segregados em área definida.',
      action: 'Crie uma área de segregação e identifique itens sem uso, obsoletos, quebrados ou em excesso.'
    },
    {
      id: 'seiri-3',
      senso: 'seiri',
      number: 3,
      title: 'Etiquetas vermelhas com prazo',
      criterion: 'As etiquetas vermelhas aplicadas informam motivo, responsável e prazo para destinação do item.',
      action: 'Complete cada etiqueta vermelha com motivo, responsável e prazo de destinação.'
    },
    {
      id: 'seiri-4',
      senso: 'seiri',
      number: 4,
      title: 'Quantidades no padrão',
      criterion: 'Estoques, amostras, sobras e materiais de consumo respeitam a quantidade definida para a operação.',
      action: 'Defina a quantidade padrão de estoque, amostras e consumo e retire o excedente da área.'
    },
    {
      id: 'seiri-5',
      senso: 'seiri',
      number: 5,
      title: 'Sem acúmulos',
      criterion: 'Não há acúmulo de itens em cantos, armários, gavetas, bancadas, sob máquinas ou em áreas de passagem.',
      action: 'Elimine acúmulos em cantos, armários, gavetas, bancadas, sob máquinas e áreas de passagem.'
    },
    {
      id: 'seiton-1',
      senso: 'seiton',
      number: 6,
      title: 'Local definido e identificado',
      criterion: 'Cada item necessário tem local definido, identificado e coerente com a frequência e a sequência de uso.',
      action: 'Defina e identifique o local de cada item necessário, de acordo com a frequência e a sequência de uso.'
    },
    {
      id: 'seiton-2',
      senso: 'seiton',
      number: 7,
      title: 'Itens no ponto de uso',
      criterion: 'Ferramentas e materiais de uso frequente estão ao alcance e retornam ao local sem procura.',
      action: 'Coloque ferramentas e materiais de uso frequente ao alcance e garanta o retorno ao local após o uso.'
    },
    {
      id: 'seiton-3',
      senso: 'seiton',
      number: 8,
      title: 'Demarcações úteis e respeitadas',
      criterion: 'Demarcações de piso, posições e limites estão legíveis, têm função clara e são respeitadas.',
      action: 'Refaça demarcações ilegíveis, deixe a função de cada limite clara e cobre o respeito na rotina.'
    },
    {
      id: 'seiton-4',
      senso: 'seiton',
      number: 9,
      title: 'Identificação que evita erro',
      criterion: 'Etiquetas, nomes e códigos permitem localizar e distinguir itens sem dúvida ou risco de troca.',
      action: 'Padronize etiquetas, nomes e códigos para localizar e distinguir itens sem risco de troca.'
    },
    {
      id: 'seiton-5',
      senso: 'seiton',
      number: 10,
      title: 'Acessos e emergências livres',
      criterion: 'Corredores, saídas, extintores, hidrantes e quadros elétricos estão desobstruídos e sinalizados.',
      action: 'Desobstrua e sinalize corredores, saídas, extintores, hidrantes e quadros elétricos imediatamente.'
    },
    {
      id: 'seiso-1',
      senso: 'seiso',
      number: 11,
      title: 'Limpeza no padrão definido',
      criterion: 'Pisos, máquinas, bancadas e pontos de contato estão limpos conforme o padrão definido para a área.',
      action: 'Defina o padrão de limpeza de pisos, máquinas, bancadas e pontos de contato e cumpra-o na rotina.'
    },
    {
      id: 'seiso-2',
      senso: 'seiso',
      number: 12,
      title: 'Limpeza que permite inspecionar',
      criterion: 'A condição de limpeza permite identificar vazamentos, folgas, trincas, desgastes e outras anomalias.',
      action: 'Limpe até o ponto em que vazamentos, folgas, trincas e desgastes fiquem visíveis na inspeção.'
    },
    {
      id: 'seiso-3',
      senso: 'seiso',
      number: 13,
      title: 'Fontes de sujeira tratadas',
      criterion: 'Fontes de sujeira (vazamentos, respingos, pó, cavacos) estão identificadas e com ação para eliminação.',
      action: 'Identifique as fontes de sujeira e abra ação para eliminar vazamentos, respingos, pó e cavacos.'
    },
    {
      id: 'seiso-4',
      senso: 'seiso',
      number: 14,
      title: 'Materiais de limpeza organizados',
      criterion: 'Materiais de limpeza estão disponíveis, identificados, em bom estado e guardados no local definido.',
      action: 'Disponibilize materiais de limpeza identificados, em bom estado e no local definido.'
    },
    {
      id: 'seiso-5',
      senso: 'seiso',
      number: 15,
      title: 'Resíduos segregados',
      criterion: 'Resíduos estão separados nos coletores corretos, identificados e retirados na frequência definida.',
      action: 'Separe resíduos nos coletores corretos, identifique-os e retire-os na frequência definida.'
    },
    {
      id: 'seiketsu-1',
      senso: 'seiketsu',
      number: 16,
      title: 'Padrão visual da área',
      criterion: 'Existe padrão visual atualizado (foto-padrão, instrução ou quadro) que mostra o estado esperado da área.',
      action: 'Publique um padrão visual atualizado da área, com foto-padrão, instrução ou quadro do estado esperado.'
    },
    {
      id: 'seiketsu-2',
      senso: 'seiketsu',
      number: 17,
      title: 'Responsabilidades definidas',
      criterion: 'As responsabilidades de 5S por área, posto ou turno estão definidas, visíveis e conhecidas pela equipe.',
      action: 'Defina, torne visíveis e comunique as responsabilidades de 5S por área, posto ou turno.'
    },
    {
      id: 'seiketsu-3',
      senso: 'seiketsu',
      number: 18,
      title: 'Padrão único de sinalização',
      criterion: 'Cores, etiquetas, quadros e sinalizações seguem uma regra única e compreensível para todos.',
      action: 'Unifique cores, etiquetas, quadros e sinalizações em uma regra única e compreensível.'
    },
    {
      id: 'seiketsu-4',
      senso: 'seiketsu',
      number: 19,
      title: 'Documentos e registros controlados',
      criterion: 'Documentos, registros e arquivos da área (físicos ou digitais) têm versão vigente, local e responsável definidos.',
      action: 'Controle versão vigente, local e responsável de documentos e registros físicos e digitais da área.'
    },
    {
      id: 'seiketsu-5',
      senso: 'seiketsu',
      number: 20,
      title: 'Desvios registrados',
      criterion: 'Desvios em relação ao padrão são registrados e encaminhados para tratamento, e não apenas observados.',
      action: 'Registre cada desvio em relação ao padrão e encaminhe o tratamento, sem deixar só no comentário verbal.'
    },
    {
      id: 'shitsuke-1',
      senso: 'shitsuke',
      number: 21,
      title: 'Rotina de verificação cumprida',
      criterion: 'A rotina de 5S (verificação diária ou equivalente) é executada e há evidência recente de realização.',
      action: 'Cumpra a verificação diária de 5S e mantenha evidência recente de que a rotina foi feita.'
    },
    {
      id: 'shitsuke-2',
      senso: 'shitsuke',
      number: 22,
      title: 'Ações anteriores tratadas',
      criterion: 'As ações da auditoria anterior foram concluídas no prazo ou têm justificativa e novo prazo registrados.',
      action: 'Feche as ações da auditoria anterior ou registre justificativa e novo prazo para cada pendência.'
    },
    {
      id: 'shitsuke-3',
      senso: 'shitsuke',
      number: 23,
      title: 'Equipe conhece o padrão',
      criterion: 'Os colaboradores explicam o padrão da área e sabem o que fazer ao identificar um desvio.',
      action: 'Treine a equipe para explicar o padrão da área e o que fazer ao identificar um desvio.'
    },
    {
      id: 'shitsuke-4',
      senso: 'shitsuke',
      number: 24,
      title: 'Liderança presente no local',
      criterion: 'A liderança verifica a área no local (Gemba) e trata desvios na rotina, sem depender de mutirões.',
      action: 'Inclua a verificação da liderança no Gemba e trate desvios na rotina, sem esperar mutirão.'
    },
    {
      id: 'shitsuke-5',
      senso: 'shitsuke',
      number: 25,
      title: 'Resultados acompanhados',
      criterion: 'A pontuação de 5S e as pendências são acompanhadas na frequência definida e comunicadas à equipe.',
      action: 'Acompanhe a pontuação de 5S e as pendências na frequência definida e comunique o resultado à equipe.'
    }
  ];

  var EXAMPLE_ANSWERS = {
    'seiri-1': 3,
    'seiri-2': 4,
    'seiri-3': 2,
    'seiri-4': 3,
    'seiri-5': 3,
    'seiton-1': 3,
    'seiton-2': 3,
    'seiton-3': 2,
    'seiton-4': 3,
    'seiton-5': 4,
    'seiso-1': 2,
    'seiso-2': 2,
    'seiso-3': 1,
    'seiso-4': 3,
    'seiso-5': 2,
    'seiketsu-1': 2,
    'seiketsu-2': 3,
    'seiketsu-3': 2,
    'seiketsu-4': 2,
    'seiketsu-5': 1,
    'shitsuke-1': 2,
    'shitsuke-2': 1,
    'shitsuke-3': 2,
    'shitsuke-4': 1,
    'shitsuke-5': 2
  };

  var SUSTAIN_ACTIONS = {
    seiri: 'Mantenha a disciplina de utilização: revise itens novos e excessos na frequência definida, antes que voltem a ocupar a área.',
    seiton: 'Mantenha a ordenação: audite locais, demarcações e acessos de emergência na rotina, sem esperar o próximo mutirão.',
    seiso: 'Mantenha a limpeza como inspeção: trate qualquer nova fonte de sujeira assim que ela aparecer.',
    seiketsu: 'Mantenha o padrão visual e o registro de desvios atualizados, com responsável e versão vigentes.',
    shitsuke: 'Mantenha a disciplina: cumpra a verificação, feche ações no prazo e acompanhe o resultado com a equipe.'
  };

  function sensoById(id) {
    for (var i = 0; i < SENSOS.length; i += 1) {
      if (SENSOS[i].id === id) return SENSOS[i];
    }
    return null;
  }

  function questionById(id) {
    for (var i = 0; i < QUESTIONS.length; i += 1) {
      if (QUESTIONS[i].id === id) return QUESTIONS[i];
    }
    return null;
  }

  function isScore(value) {
    return typeof value === 'number' && isFinite(value) && value === Math.round(value) && value >= 0 && value <= MAX_SCORE;
  }

  function parseScore(value) {
    if (typeof value === 'number') return isScore(value) ? value : NaN;
    if (value == null) return NaN;
    var raw = String(value).trim();
    if (!raw) return NaN;
    if (!/^[0-4]$/.test(raw)) return NaN;
    return Number(raw);
  }

  function formatPercent(ratio) {
    if (typeof ratio !== 'number' || !isFinite(ratio)) return '—';
    var pct = Math.round(ratio * 1000) / 10;
    return pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  }

  function classifyMaturity(ratio) {
    if (typeof ratio !== 'number' || !isFinite(ratio)) return null;
    var clamped = Math.min(1, Math.max(0, ratio));
    for (var i = 0; i < LEVELS.length; i += 1) {
      if (clamped < LEVELS[i].maxExclusive) return LEVELS[i];
    }
    return LEVELS[LEVELS.length - 1];
  }

  function emptyAnswers() {
    var answers = {};
    QUESTIONS.forEach(function (question) {
      answers[question.id] = null;
    });
    return answers;
  }

  function normalizeAnswers(raw) {
    var answers = emptyAnswers();
    var errors = {};
    var missing = [];
    var source = raw && typeof raw === 'object' ? raw : {};

    QUESTIONS.forEach(function (question) {
      var parsed = parseScore(source[question.id]);
      if (Number.isNaN(parsed)) {
        missing.push(question.id);
        if (source[question.id] != null && String(source[question.id]).trim() !== '') {
          errors[question.id] = 'Informe uma nota de 0 a 4.';
        }
      } else {
        answers[question.id] = parsed;
      }
    });

    return { answers: answers, missing: missing, errors: errors };
  }

  function scoreSenso(sensoId, answers) {
    var items = QUESTIONS.filter(function (question) {
      return question.senso === sensoId;
    });
    var sum = 0;
    items.forEach(function (question) {
      sum += answers[question.id];
    });
    var max = items.length * MAX_SCORE;
    var ratio = max ? sum / max : 0;
    var senso = sensoById(sensoId);
    return {
      id: sensoId,
      code: senso.code,
      name: senso.name,
      meaning: senso.meaning,
      label: senso.code + ' · ' + senso.name + ' (' + senso.meaning + ')',
      sum: sum,
      max: max,
      items: items.length,
      ratio: ratio,
      percentLabel: formatPercent(ratio),
      level: classifyMaturity(ratio)
    };
  }

  function compareWeakness(a, b) {
    if (a.score !== b.score) return a.score - b.score;
    if (a.sensoRatio !== b.sensoRatio) return a.sensoRatio - b.sensoRatio;
    return a.number - b.number;
  }

  function selectPriorityActions(answers, sensoScores) {
    var sensoRatio = {};
    sensoScores.forEach(function (senso) {
      sensoRatio[senso.id] = senso.ratio;
    });

    var ranked = QUESTIONS.map(function (question) {
      return {
        id: question.id,
        number: question.number,
        senso: question.senso,
        sensoLabel: sensoById(question.senso).code + ' ' + sensoById(question.senso).name,
        title: question.title,
        criterion: question.criterion,
        score: answers[question.id],
        scoreLabel: SCORE_SCALE[answers[question.id]].label,
        sensoRatio: sensoRatio[question.senso],
        action: question.action
      };
    }).sort(compareWeakness);

    var weakest = ranked.slice(0, 3);
    var allSustained = ranked.every(function (item) {
      return item.score === MAX_SCORE;
    });

    if (allSustained) {
      var weakestSensos = sensoScores.slice().sort(function (a, b) {
        if (a.ratio !== b.ratio) return a.ratio - b.ratio;
        return sensoById(a.id).order - sensoById(b.id).order;
      });
      return weakestSensos.slice(0, 3).map(function (senso, index) {
        return {
          rank: index + 1,
          id: senso.id,
          number: null,
          senso: senso.id,
          sensoLabel: senso.code + ' ' + senso.name,
          title: 'Sustentar ' + senso.name,
          criterion: 'Todos os itens deste diagnóstico estão sustentados.',
          score: MAX_SCORE,
          scoreLabel: SCORE_SCALE[MAX_SCORE].label,
          action: SUSTAIN_ACTIONS[senso.id],
          sustainment: true
        };
      });
    }

    return weakest.map(function (item, index) {
      return {
        rank: index + 1,
        id: item.id,
        number: item.number,
        senso: item.senso,
        sensoLabel: item.sensoLabel,
        title: item.title,
        criterion: item.criterion,
        score: item.score,
        scoreLabel: item.scoreLabel,
        action: item.action,
        sustainment: false
      };
    });
  }

  function calculateDiagnosis(rawAnswers) {
    var normalized = normalizeAnswers(rawAnswers);
    if (normalized.missing.length) {
      return {
        ok: false,
        errors: normalized.errors,
        missing: normalized.missing,
        answered: TOTAL_ITEMS - normalized.missing.length,
        total: TOTAL_ITEMS
      };
    }

    var answers = normalized.answers;
    var sensoScores = SENSOS.map(function (senso) {
      return scoreSenso(senso.id, answers);
    });
    var sum = 0;
    QUESTIONS.forEach(function (question) {
      sum += answers[question.id];
    });
    var max = TOTAL_ITEMS * MAX_SCORE;
    var ratio = sum / max;
    var weakestSenso = sensoScores.slice().sort(function (a, b) {
      if (a.ratio !== b.ratio) return a.ratio - b.ratio;
      return sensoById(a.id).order - sensoById(b.id).order;
    })[0];

    return {
      ok: true,
      errors: {},
      missing: [],
      answered: TOTAL_ITEMS,
      total: TOTAL_ITEMS,
      answers: answers,
      sum: sum,
      max: max,
      ratio: ratio,
      percentLabel: formatPercent(ratio),
      level: classifyMaturity(ratio),
      sensos: sensoScores,
      weakestSenso: weakestSenso,
      priorities: selectPriorityActions(answers, sensoScores)
    };
  }

  function buildSummaryText(result, options) {
    if (!result || !result.ok) return '';
    var opts = options || {};
    var url = opts.url || 'https://jbprocesstech.com.br/diagnostico-5s/';
    var lines = [
      'Diagnóstico de Maturidade 5S — JB Process & Tech',
      url,
      '',
      'Pontuação geral: ' + result.percentLabel + ' (' + result.sum + ' de ' + result.max + ' pontos)',
      'Nível de maturidade: ' + result.level.label,
      result.level.description,
      '',
      'Pontuação por senso'
    ];

    result.sensos.forEach(function (senso) {
      lines.push('- ' + senso.label + ': ' + senso.percentLabel + ' (' + senso.sum + '/' + senso.max + ') · ' + senso.level.label);
    });

    lines.push('', '3 ações prioritárias');
    result.priorities.forEach(function (item) {
      var prefix = item.number ? item.number + '. ' + item.sensoLabel + ' — ' + item.title : item.sensoLabel + ' — ' + item.title;
      lines.push(item.rank + ') ' + prefix + ' · nota ' + item.score + ' (' + item.scoreLabel + ')');
      lines.push('   ' + item.action);
    });

    lines.push(
      '',
      'Escala: 0 Não conforme · 1 Inicial · 2 Parcial · 3 Conforme · 4 Sustentado.',
      'Este diagnóstico é uma autoavaliação no navegador e não substitui uma auditoria 5S no local.'
    );
    return lines.join('\n');
  }

  return {
    MAX_SCORE: MAX_SCORE,
    ITEMS_PER_SENSO: ITEMS_PER_SENSO,
    TOTAL_ITEMS: TOTAL_ITEMS,
    SCORE_SCALE: SCORE_SCALE,
    SENSOS: SENSOS,
    LEVELS: LEVELS,
    QUESTIONS: QUESTIONS,
    EXAMPLE_ANSWERS: EXAMPLE_ANSWERS,
    parseScore: parseScore,
    formatPercent: formatPercent,
    classifyMaturity: classifyMaturity,
    calculateDiagnosis: calculateDiagnosis,
    selectPriorityActions: selectPriorityActions,
    buildSummaryText: buildSummaryText,
    questionById: questionById,
    sensoById: sensoById
  };
});
