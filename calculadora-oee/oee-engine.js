/**
 * Motor determinístico da Calculadora de OEE + Custo das Perdas.
 * Sem dependência de DOM: pode ser usado no navegador e nos testes Node.
 *
 * Fórmulas (tempo em minutos, ciclo em segundos):
 *   Tempo em operação     = Tempo planejado − Paradas
 *   Disponibilidade       = Tempo em operação / Tempo planejado
 *   Performance           = (Ciclo ideal × Produção total) / Tempo em operação
 *   Qualidade             = Unidades boas / Produção total
 *   OEE                   = Disponibilidade × Performance × Qualidade
 *
 * Custo das perdas (abordagem temporal Lean/TPM):
 *   Perda de disponibilidade = paradas × custo horário
 *   Perda de performance     = max(0, tempo em operação − ciclo ideal × produção) × custo horário
 *   Perda de qualidade       = ciclo ideal × refugo × custo horário
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OeeEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var BANDS = {
    critical: {
      id: 'critico',
      label: 'Crítico / Alta oportunidade de ganho',
      shortLabel: 'Crítico',
      description: 'OEE abaixo de 65%. Há espaço relevante para recuperar capacidade e reduzir o custo das perdas.'
    },
    competitive: {
      id: 'competitivo',
      label: 'Competitivo',
      shortLabel: 'Competitivo',
      description: 'OEE entre 65% e 85%. A operação está em faixa intermediária; o maior pilar de perda ainda merece plano de ação.'
    },
    worldClass: {
      id: 'classe-mundial',
      label: 'Classe Mundial',
      shortLabel: 'Classe Mundial',
      description: 'OEE igual ou acima de 85%. Referência geral de excelência em Lean/TPM; a meta real depende do processo.'
    }
  };

  var BAND_NOTE = 'Faixas de referência geral de Lean/TPM: abaixo de 65% crítico, de 65% a 85% competitivo e a partir de 85% classe mundial. Não substituem a meta específica do seu processo.';

  var EXAMPLE_INPUT = {
    plannedMinutes: 480,
    downtimeMinutes: 47,
    idealCycleSeconds: 12,
    totalUnits: 1800,
    goodUnits: 1710,
    scrapUnits: 90,
    costPerHour: 850,
    shiftsPerMonth: 44
  };

  var RECOMMENDATIONS = {
    disponibilidade: [
      'Classifique as paradas não planejadas por causa (quebra, falta de material, espera, setup não planejado) e ataque primeiro as poucas causas que concentram a maior parte do tempo perdido.',
      'Implante rotina de manutenção autônoma e inspeção nos equipamentos críticos para reduzir falhas repetitivas antes que virem parada de linha.',
      'Padronize a passagem de turno, o abastecimento e a liberação da linha para eliminar esperas evitáveis no início e no meio do turno.'
    ],
    performance: [
      'Compare o ciclo real com o ciclo ideal e registre microparadas, pequenas esperas e perda de ritmo — em geral elas somam mais tempo do que as paradas longas.',
      'Revise o balanceamento da linha, a alimentação de materiais e a restrição do gargalo que impede operar no tempo padrão.',
      'Se o ciclo ideal estiver antigo ou otimista demais, recalibre o padrão com estudo de tempos antes de cobrar a equipe pelo indicador.'
    ],
    qualidade: [
      'Separe refugo de retrabalho e ataque as famílias de defeito que mais consomem unidades, no ponto em que o defeito nasce.',
      'Coloque controle no processo: padrão visual, inspeção na fonte e dispositivos à prova de erro (poka-yoke) para o defeito não avançar.',
      'Revise parâmetros de processo, treinamento no posto e condição básica (5S, dispositivos e matéria-prima) antes de ampliar a inspeção no final da linha.'
    ]
  };

  var PILLAR_LABELS = {
    disponibilidade: 'Disponibilidade',
    performance: 'Performance',
    qualidade: 'Qualidade'
  };

  function isFiniteNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function parseLocaleNumber(value) {
    if (typeof value === 'number') {
      return isFinite(value) ? value : NaN;
    }
    if (value == null) return NaN;
    var raw = String(value).trim();
    if (!raw) return NaN;
    raw = raw.replace(/\s/g, '').replace(/R\$/gi, '');
    if (raw.indexOf(',') !== -1 && raw.indexOf('.') !== -1) {
      raw = raw.replace(/\./g, '').replace(',', '.');
    } else if (raw.indexOf(',') !== -1) {
      raw = raw.replace(',', '.');
    } else if (/^-?\d{1,3}(\.\d{3})+$/.test(raw)) {
      raw = raw.replace(/\./g, '');
    }
    if (!/^-?\d+(\.\d+)?$/.test(raw)) return NaN;
    var parsed = Number(raw);
    return isFinite(parsed) ? parsed : NaN;
  }

  function nearlyEqual(a, b, epsilon) {
    return Math.abs(a - b) <= (epsilon == null ? 1e-9 : epsilon);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function hoursFromMinutes(minutes) {
    return minutes / 60;
  }

  function hoursFromSeconds(seconds) {
    return seconds / 3600;
  }

  function classifyOee(oeeRatio) {
    if (!isFiniteNumber(oeeRatio)) return null;
    if (oeeRatio < 0.65) return BANDS.critical;
    if (oeeRatio < 0.85) return BANDS.competitive;
    return BANDS.worldClass;
  }

  function formatPercent(ratio, digits) {
    if (!isFiniteNumber(ratio)) return '—';
    var places = digits == null ? 1 : digits;
    var factor = Math.pow(10, places);
    var pct = Math.round((ratio * 100 + Number.EPSILON) * factor) / factor;
    return pct.toLocaleString('pt-BR', {
      minimumFractionDigits: places,
      maximumFractionDigits: places
    }) + '%';
  }

  function formatNumber(value, digits) {
    if (!isFiniteNumber(value)) return '—';
    var places = digits == null ? 0 : digits;
    return value.toLocaleString('pt-BR', {
      minimumFractionDigits: places,
      maximumFractionDigits: places
    });
  }

  function formatBRL(value) {
    if (!isFiniteNumber(value)) return '—';
    return value.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    });
  }

  function formatMinutes(value) {
    if (!isFiniteNumber(value)) return '—';
    var digits = nearlyEqual(value, Math.round(value), 1e-6) ? 0 : 1;
    return formatNumber(value, digits) + ' min';
  }

  function piecesPerMinute(idealCycleSeconds) {
    if (!isFiniteNumber(idealCycleSeconds) || idealCycleSeconds <= 0) return NaN;
    return 60 / idealCycleSeconds;
  }

  function complementUnits(totalUnits, knownUnits) {
    if (!isFiniteNumber(totalUnits) || !isFiniteNumber(knownUnits)) return NaN;
    return totalUnits - knownUnits;
  }

  function emptyErrors() {
    return {
      plannedMinutes: '',
      downtimeMinutes: '',
      idealCycleSeconds: '',
      totalUnits: '',
      goodUnits: '',
      scrapUnits: '',
      costPerHour: '',
      shiftsPerMonth: '',
      form: ''
    };
  }

  function validateInputs(raw) {
    var errors = emptyErrors();
    var values = {
      plannedMinutes: parseLocaleNumber(raw && raw.plannedMinutes),
      downtimeMinutes: parseLocaleNumber(raw && raw.downtimeMinutes),
      idealCycleSeconds: parseLocaleNumber(raw && raw.idealCycleSeconds),
      totalUnits: parseLocaleNumber(raw && raw.totalUnits),
      goodUnits: parseLocaleNumber(raw && raw.goodUnits),
      scrapUnits: parseLocaleNumber(raw && raw.scrapUnits),
      costPerHour: parseLocaleNumber(raw && raw.costPerHour),
      shiftsPerMonth: parseLocaleNumber(raw && raw.shiftsPerMonth)
    };

    if (!isFiniteNumber(values.plannedMinutes)) {
      errors.plannedMinutes = 'Informe o tempo planejado de produção do turno, em minutos.';
    } else if (values.plannedMinutes <= 0) {
      errors.plannedMinutes = 'O tempo planejado precisa ser maior que zero.';
    }

    if (!isFiniteNumber(values.downtimeMinutes)) {
      errors.downtimeMinutes = 'Informe o tempo de paradas não planejadas, em minutos. Use 0 se não houve parada.';
    } else if (values.downtimeMinutes < 0) {
      errors.downtimeMinutes = 'O tempo de paradas não pode ser negativo.';
    } else if (isFiniteNumber(values.plannedMinutes) && values.downtimeMinutes > values.plannedMinutes) {
      errors.downtimeMinutes = 'As paradas não podem ser maiores que o tempo planejado do turno.';
    } else if (isFiniteNumber(values.plannedMinutes) && nearlyEqual(values.downtimeMinutes, values.plannedMinutes)) {
      errors.downtimeMinutes = 'As paradas ocuparam todo o turno. Sem tempo em operação, não é possível calcular Performance e OEE.';
    }

    if (!isFiniteNumber(values.idealCycleSeconds)) {
      errors.idealCycleSeconds = 'Informe o tempo de ciclo ideal, em segundos por unidade.';
    } else if (values.idealCycleSeconds <= 0) {
      errors.idealCycleSeconds = 'O tempo de ciclo ideal precisa ser maior que zero.';
    }

    if (!isFiniteNumber(values.totalUnits)) {
      errors.totalUnits = 'Informe a produção total do turno, em unidades.';
    } else if (values.totalUnits <= 0) {
      errors.totalUnits = 'A produção total precisa ser maior que zero.';
    } else if (!nearlyEqual(values.totalUnits, Math.round(values.totalUnits), 1e-9)) {
      errors.totalUnits = 'A produção total deve ser um número inteiro de unidades.';
    }

    var hasGood = isFiniteNumber(values.goodUnits);
    var hasScrap = isFiniteNumber(values.scrapUnits);

    if (!hasGood && !hasScrap) {
      errors.goodUnits = 'Informe as unidades boas ou o refugo. O complementar é calculado automaticamente.';
      errors.scrapUnits = 'Informe o refugo ou as unidades boas.';
    }

    if (hasGood) {
      if (values.goodUnits < 0) {
        errors.goodUnits = 'As unidades boas não podem ser negativas.';
      } else if (!nearlyEqual(values.goodUnits, Math.round(values.goodUnits), 1e-9)) {
        errors.goodUnits = 'As unidades boas devem ser um número inteiro.';
      } else if (isFiniteNumber(values.totalUnits) && values.goodUnits > values.totalUnits) {
        errors.goodUnits = 'As unidades boas não podem ser maiores que a produção total.';
      }
    }

    if (hasScrap) {
      if (values.scrapUnits < 0) {
        errors.scrapUnits = 'O refugo não pode ser negativo.';
      } else if (!nearlyEqual(values.scrapUnits, Math.round(values.scrapUnits), 1e-9)) {
        errors.scrapUnits = 'O refugo deve ser um número inteiro de unidades.';
      } else if (isFiniteNumber(values.totalUnits) && values.scrapUnits > values.totalUnits) {
        errors.scrapUnits = 'O refugo não pode ser maior que a produção total.';
      }
    }

    if (hasGood && hasScrap && isFiniteNumber(values.totalUnits) && !errors.goodUnits && !errors.scrapUnits && !errors.totalUnits) {
      if (!nearlyEqual(values.goodUnits + values.scrapUnits, values.totalUnits, 1e-9)) {
        errors.goodUnits = 'Unidades boas e refugo precisam somar a produção total.';
        errors.scrapUnits = 'Unidades boas e refugo precisam somar a produção total.';
      }
    }

    if (!hasGood && hasScrap && isFiniteNumber(values.totalUnits) && !errors.scrapUnits && !errors.totalUnits) {
      values.goodUnits = complementUnits(values.totalUnits, values.scrapUnits);
    }
    if (hasGood && !hasScrap && isFiniteNumber(values.totalUnits) && !errors.goodUnits && !errors.totalUnits) {
      values.scrapUnits = complementUnits(values.totalUnits, values.goodUnits);
    }

    if (!isFiniteNumber(values.costPerHour)) {
      errors.costPerHour = 'Informe o custo por hora da linha ou máquina parada, em R$. Use 0 se quiser apenas o OEE.';
    } else if (values.costPerHour < 0) {
      errors.costPerHour = 'O custo por hora não pode ser negativo.';
    }

    if (!isFiniteNumber(values.shiftsPerMonth)) {
      errors.shiftsPerMonth = 'Informe quantos turnos equivalentes ocorrem no mês, para a projeção.';
    } else if (values.shiftsPerMonth <= 0) {
      errors.shiftsPerMonth = 'A quantidade de turnos por mês precisa ser maior que zero.';
    }

    var ok = Object.keys(errors).every(function (key) {
      return !errors[key];
    });

    if (!ok) {
      errors.form = 'Revise os campos destacados para calcular o OEE e o custo das perdas.';
    }

    return { ok: ok, errors: errors, values: values };
  }

  function pickBottleneck(losses) {
    var ranking = [
      { id: 'disponibilidade', cost: losses.disponibilidade.costShift, ratio: losses.disponibilidade.ratio },
      { id: 'performance', cost: losses.performance.costShift, ratio: losses.performance.ratio },
      { id: 'qualidade', cost: losses.qualidade.costShift, ratio: losses.qualidade.ratio }
    ];

    ranking.sort(function (a, b) {
      if (!nearlyEqual(b.cost, a.cost, 0.005)) return b.cost - a.cost;
      return a.ratio - b.ratio;
    });

    var top = ranking[0];
    var tied = ranking.filter(function (item) {
      return nearlyEqual(item.cost, top.cost, 0.005);
    });

    return {
      id: top.id,
      label: PILLAR_LABELS[top.id],
      costShift: top.cost,
      tied: tied.length > 1,
      tiedIds: tied.map(function (item) { return item.id; })
    };
  }

  function calculateOee(raw) {
    var validation = validateInputs(raw);
    if (!validation.ok) {
      return {
        ok: false,
        errors: validation.errors,
        values: validation.values
      };
    }

    var v = validation.values;
    var operatingMinutes = v.plannedMinutes - v.downtimeMinutes;
    var operatingSeconds = operatingMinutes * 60;
    var idealSecondsForTotal = v.idealCycleSeconds * v.totalUnits;
    var idealSecondsForGood = v.idealCycleSeconds * v.goodUnits;
    var idealSecondsForScrap = v.idealCycleSeconds * v.scrapUnits;

    var availability = operatingMinutes / v.plannedMinutes;
    var performance = idealSecondsForTotal / operatingSeconds;
    var quality = v.goodUnits / v.totalUnits;
    var oeeProduct = availability * performance * quality;
    var oee = (v.idealCycleSeconds * v.goodUnits) / (v.plannedMinutes * 60);
    if (!isFiniteNumber(oee)) oee = oeeProduct;

    var performanceAboveIdeal = performance > 1 + 1e-12;
    var performanceWarning = performanceAboveIdeal
      ? 'A Performance passou de 100%. Isso costuma indicar tempo de ciclo ideal descalibrado (padrão lento demais) ou apontamento inconsistente. O cálculo foi mantido; o custo de perda de Performance foi limitado a zero para não gerar crédito fictício.'
      : '';

    var availabilityLossMinutes = v.downtimeMinutes;
    var performanceLossMinutesRaw = operatingMinutes - idealSecondsForTotal / 60;
    var performanceLossMinutes = Math.max(0, performanceLossMinutesRaw);
    var qualityLossMinutes = idealSecondsForScrap / 60;
    var valuableMinutes = idealSecondsForGood / 60;
    var totalLossMinutes = availabilityLossMinutes + performanceLossMinutes + qualityLossMinutes;

    var costPerMinute = v.costPerHour / 60;
    var availabilityCost = availabilityLossMinutes * costPerMinute;
    var performanceCost = performanceLossMinutes * costPerMinute;
    var qualityCost = qualityLossMinutes * costPerMinute;
    var totalCostShift = availabilityCost + performanceCost + qualityCost;
    var totalCostMonth = totalCostShift * v.shiftsPerMonth;

    var losses = {
      disponibilidade: {
        id: 'disponibilidade',
        label: 'Disponibilidade',
        cause: 'Tempo parado não planejado',
        minutes: availabilityLossMinutes,
        hours: hoursFromMinutes(availabilityLossMinutes),
        costShift: availabilityCost,
        costMonth: availabilityCost * v.shiftsPerMonth,
        ratio: availability
      },
      performance: {
        id: 'performance',
        label: 'Performance',
        cause: 'Velocidade abaixo do ideal, microparadas e perda de ritmo',
        minutes: performanceLossMinutes,
        minutesRaw: performanceLossMinutesRaw,
        hours: hoursFromMinutes(performanceLossMinutes),
        costShift: performanceCost,
        costMonth: performanceCost * v.shiftsPerMonth,
        ratio: performance
      },
      qualidade: {
        id: 'qualidade',
        label: 'Qualidade',
        cause: 'Refugo e unidades defeituosas',
        minutes: qualityLossMinutes,
        hours: hoursFromMinutes(qualityLossMinutes),
        costShift: qualityCost,
        costMonth: qualityCost * v.shiftsPerMonth,
        ratio: quality
      }
    };

    var bottleneck = pickBottleneck(losses);
    var band = classifyOee(oee);

    return {
      ok: true,
      errors: validation.errors,
      values: v,
      operatingMinutes: operatingMinutes,
      piecesPerMinute: piecesPerMinute(v.idealCycleSeconds),
      theoreticalUnitsOperating: operatingSeconds / v.idealCycleSeconds,
      availability: availability,
      performance: performance,
      quality: quality,
      oee: oee,
      performanceAboveIdeal: performanceAboveIdeal,
      performanceWarning: performanceWarning,
      band: band,
      bandNote: BAND_NOTE,
      valuableMinutes: valuableMinutes,
      totalLossMinutes: totalLossMinutes,
      losses: losses,
      totalCostShift: totalCostShift,
      totalCostMonth: totalCostMonth,
      bottleneck: bottleneck,
      recommendations: RECOMMENDATIONS[bottleneck.id].slice(),
      identityOee: (v.idealCycleSeconds * v.goodUnits) / (v.plannedMinutes * 60)
    };
  }

  function buildDiagnosisText(result, options) {
    if (!result || !result.ok) return '';
    var opts = options || {};
    var url = opts.url || 'https://jbprocesstech.com.br/calculadora-oee/';
    var v = result.values;
    var lines = [
      'Diagnóstico de OEE — JB Process & Tech',
      url,
      '',
      'Dados do turno',
      '- Tempo planejado: ' + formatMinutes(v.plannedMinutes),
      '- Paradas não planejadas: ' + formatMinutes(v.downtimeMinutes),
      '- Tempo em operação: ' + formatMinutes(result.operatingMinutes),
      '- Ciclo ideal: ' + formatNumber(v.idealCycleSeconds, v.idealCycleSeconds % 1 ? 2 : 0) + ' s/unidade (' + formatNumber(result.piecesPerMinute, 2) + ' peças/min)',
      '- Produção total: ' + formatNumber(v.totalUnits) + ' un',
      '- Unidades boas: ' + formatNumber(v.goodUnits) + ' un',
      '- Refugo: ' + formatNumber(v.scrapUnits) + ' un',
      '- Custo da linha: ' + formatBRL(v.costPerHour) + '/h',
      '- Turnos por mês: ' + formatNumber(v.shiftsPerMonth, v.shiftsPerMonth % 1 ? 1 : 0),
      '',
      'Resultados',
      '- Disponibilidade: ' + formatPercent(result.availability),
      '- Performance: ' + formatPercent(result.performance),
      '- Qualidade: ' + formatPercent(result.quality),
      '- OEE: ' + formatPercent(result.oee) + ' (' + result.band.label + ')',
      '',
      'Impacto financeiro estimado das perdas',
      '- Disponibilidade: ' + formatBRL(result.losses.disponibilidade.costShift) + ' / turno · ' + formatBRL(result.losses.disponibilidade.costMonth) + ' / mês',
      '- Performance: ' + formatBRL(result.losses.performance.costShift) + ' / turno · ' + formatBRL(result.losses.performance.costMonth) + ' / mês',
      '- Qualidade: ' + formatBRL(result.losses.qualidade.costShift) + ' / turno · ' + formatBRL(result.losses.qualidade.costMonth) + ' / mês',
      '- Total: ' + formatBRL(result.totalCostShift) + ' / turno · ' + formatBRL(result.totalCostMonth) + ' / mês',
      '',
      'Maior gargalo: ' + result.bottleneck.label + (result.bottleneck.tied ? ' (empate técnico entre pilares)' : ''),
      'Recomendações práticas:'
    ];

    result.recommendations.forEach(function (item, index) {
      lines.push((index + 1) + '. ' + item);
    });

    if (result.performanceWarning) {
      lines.push('', 'Atenção: ' + result.performanceWarning);
    }

    lines.push(
      '',
      result.bandNote,
      'Estimativa didática com base no custo horário informado. Não substitui análise de engenharia no processo.',
      'Calculadora gratuita: ' + url
    );

    return lines.join('\n');
  }

  return {
    BANDS: BANDS,
    BAND_NOTE: BAND_NOTE,
    EXAMPLE_INPUT: EXAMPLE_INPUT,
    RECOMMENDATIONS: RECOMMENDATIONS,
    parseLocaleNumber: parseLocaleNumber,
    piecesPerMinute: piecesPerMinute,
    complementUnits: complementUnits,
    classifyOee: classifyOee,
    formatPercent: formatPercent,
    formatNumber: formatNumber,
    formatBRL: formatBRL,
    formatMinutes: formatMinutes,
    validateInputs: validateInputs,
    calculateOee: calculateOee,
    buildDiagnosisText: buildDiagnosisText,
    clamp: clamp,
    hoursFromSeconds: hoursFromSeconds
  };
});
