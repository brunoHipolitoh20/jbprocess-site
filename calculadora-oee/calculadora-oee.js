(function () {
  'use strict';

  var engine = window.OeeEngine;
  var importer = window.OeeImport;
  if (!engine) return;

  var form = document.getElementById('oeeForm');
  var fields = {
    plannedMinutes: document.getElementById('plannedMinutes'),
    downtimeMinutes: document.getElementById('downtimeMinutes'),
    idealCycleSeconds: document.getElementById('idealCycleSeconds'),
    totalUnits: document.getElementById('totalUnits'),
    goodUnits: document.getElementById('goodUnits'),
    scrapUnits: document.getElementById('scrapUnits'),
    costPerHour: document.getElementById('costPerHour'),
    shiftsPerMonth: document.getElementById('shiftsPerMonth')
  };
  var errors = {
    plannedMinutes: document.getElementById('err-plannedMinutes'),
    downtimeMinutes: document.getElementById('err-downtimeMinutes'),
    idealCycleSeconds: document.getElementById('err-idealCycleSeconds'),
    totalUnits: document.getElementById('err-totalUnits'),
    goodUnits: document.getElementById('err-goodUnits'),
    scrapUnits: document.getElementById('err-scrapUnits'),
    costPerHour: document.getElementById('err-costPerHour'),
    shiftsPerMonth: document.getElementById('err-shiftsPerMonth')
  };

  var cycleReadout = document.getElementById('cycleReadout');
  var formStatus = document.getElementById('formStatus');
  var emptyState = document.getElementById('emptyState');
  var results = document.getElementById('results');
  var copyStatus = document.getElementById('copyStatus');
  var lastResult = null;
  var lastImport = null;
  var importMode = false;
  var syncing = false;
  var lastEditedUnits = 'good';

  function rawValues() {
    return {
      plannedMinutes: fields.plannedMinutes.value,
      downtimeMinutes: fields.downtimeMinutes.value,
      idealCycleSeconds: fields.idealCycleSeconds.value,
      totalUnits: fields.totalUnits.value,
      goodUnits: fields.goodUnits.value,
      scrapUnits: fields.scrapUnits.value,
      costPerHour: fields.costPerHour.value,
      shiftsPerMonth: fields.shiftsPerMonth.value
    };
  }

  function setFieldState(name, message) {
    var input = fields[name];
    var errorEl = errors[name];
    if (!input || !errorEl) return;
    if (message) {
      input.setAttribute('aria-invalid', 'true');
      errorEl.textContent = message;
    } else {
      input.removeAttribute('aria-invalid');
      errorEl.textContent = '';
    }
  }

  function clearErrors() {
    Object.keys(errors).forEach(function (name) {
      setFieldState(name, '');
    });
    formStatus.textContent = '';
  }

  function updateCycleReadout() {
    var cycle = engine.parseLocaleNumber(fields.idealCycleSeconds.value);
    var ppm = engine.piecesPerMinute(cycle);
    if (!isFinite(ppm)) {
      cycleReadout.textContent = 'Informe o ciclo em segundos por unidade para ver a conversão em peças/minuto.';
      return;
    }
    cycleReadout.textContent = engine.formatNumber(cycle, cycle % 1 ? 2 : 0) + ' s/unidade = ' + engine.formatNumber(ppm, 2) + ' peças/minuto.';
  }

  function syncComplement(source) {
    if (syncing) return;
    var total = engine.parseLocaleNumber(fields.totalUnits.value);
    if (!isFinite(total)) return;
    syncing = true;
    if (source === 'good' || (source === 'total' && lastEditedUnits === 'good')) {
      var good = engine.parseLocaleNumber(fields.goodUnits.value);
      if (isFinite(good)) {
        var scrap = engine.complementUnits(total, good);
        if (isFinite(scrap) && scrap >= 0 && scrap <= total) {
          fields.scrapUnits.value = String(scrap);
        }
      }
    } else if (source === 'scrap' || (source === 'total' && lastEditedUnits === 'scrap')) {
      var scrapUnits = engine.parseLocaleNumber(fields.scrapUnits.value);
      if (isFinite(scrapUnits)) {
        var goodUnits = engine.complementUnits(total, scrapUnits);
        if (isFinite(goodUnits) && goodUnits >= 0 && goodUnits <= total) {
          fields.goodUnits.value = String(goodUnits);
        }
      }
    }
    syncing = false;
  }

  function setBar(id, ratio) {
    var bar = document.getElementById(id);
    var fill = bar.querySelector('i');
    var width = Math.max(0, Math.min(100, (ratio || 0) * 100));
    fill.style.width = width + '%';
    bar.classList.toggle('over', ratio > 1);
    bar.setAttribute('aria-valuenow', String(Math.round((ratio || 0) * 1000) / 10));
  }

  function renderEmpty() {
    lastResult = null;
    results.hidden = true;
    emptyState.hidden = false;
    copyStatus.textContent = '';
    var lossShiftHead = document.getElementById('lossShiftHead');
    if (lossShiftHead) lossShiftHead.textContent = 'R$/turno';
  }

  function renderResult(result) {
    lastResult = result;
    emptyState.hidden = true;
    results.hidden = false;

    document.getElementById('oeeValue').textContent = engine.formatPercent(result.oee);
    document.getElementById('oeeMeterLabel').textContent = engine.formatPercent(result.oee);
    var bandEl = document.getElementById('oeeBand');
    bandEl.className = 'band ' + result.band.id;
    bandEl.textContent = result.band.label;
    document.getElementById('oeeBandDesc').textContent = result.band.description;
    document.getElementById('bandNote').textContent = result.bandNote;

    document.getElementById('availabilityValue').textContent = engine.formatPercent(result.availability);
    document.getElementById('performanceValue').textContent = engine.formatPercent(result.performance);
    document.getElementById('qualityValue').textContent = engine.formatPercent(result.quality);
    document.getElementById('operatingValue').textContent = engine.formatMinutes(result.operatingMinutes);

    setBar('barOee', result.oee);
    setBar('barAvailability', result.availability);
    setBar('barPerformance', result.performance);
    setBar('barQuality', result.quality);

    var warn = document.getElementById('performanceWarn');
    if (result.performanceWarning) {
      warn.hidden = false;
      warn.textContent = result.performanceWarning;
    } else {
      warn.hidden = true;
      warn.textContent = '';
    }

    document.getElementById('costShiftLabel').textContent = result.mode === 'consolidated'
      ? 'Perda do período importado'
      : 'Perda estimada / turno';
    document.getElementById('lossShiftHead').textContent = result.mode === 'consolidated' ? 'R$ período' : 'R$/turno';
    document.getElementById('costShift').textContent = engine.formatBRL(result.totalCostShift);
    document.getElementById('costMonth').textContent = engine.formatBRL(result.totalCostMonth);

    ['disponibilidade', 'performance', 'qualidade'].forEach(function (id) {
      var row = document.getElementById('loss-' + id);
      var loss = result.losses[id];
      row.classList.toggle('bottleneck', result.bottleneck.id === id);
      row.querySelector('[data-col="minutes"]').textContent = engine.formatMinutes(loss.minutes);
      row.querySelector('[data-col="shift"]').textContent = engine.formatBRL(loss.costShift);
      row.querySelector('[data-col="month"]').textContent = engine.formatBRL(loss.costMonth);
    });

    document.getElementById('bottleneckTitle').textContent = 'Maior gargalo: ' + result.bottleneck.label;
    document.getElementById('bottleneckText').textContent = result.mode === 'consolidated'
      ? 'No período importado, o pilar que mais pesa no custo estimado das perdas é ' + result.bottleneck.label + ' (' + engine.formatBRL(result.bottleneck.costShift) + ').'
      : result.bottleneck.tied
        ? 'Há empate técnico no custo estimado. O destaque segue o pilar com menor indicador entre os empatados: ' + result.bottleneck.label + '.'
        : 'Neste turno, o pilar que mais pesa no custo estimado das perdas é ' + result.bottleneck.label + ' (' + engine.formatBRL(result.bottleneck.costShift) + ' por turno).';

    var recs = document.getElementById('recs');
    recs.innerHTML = '';
    result.recommendations.forEach(function (text) {
      var li = document.createElement('li');
      li.textContent = text;
      recs.appendChild(li);
    });

    var wa = document.getElementById('ctaWhatsappResult');
    if (wa) {
      var diagnosis = importer && result.mode === 'consolidated'
        ? importer.buildConsolidatedDiagnosisText(result, lastImport)
        : engine.buildDiagnosisText(result);
      var msg = 'Olá! Usei a Calculadora de OEE da JB Process & Tech e gostaria de conversar sobre um diagnóstico de processos.\n\n' + diagnosis;
      wa.href = 'https://wa.me/5518996328579?text=' + encodeURIComponent(msg);
    }
  }

  function setImportStatus(message, isError) {
    var el = document.getElementById('importStatus');
    if (!el) return;
    el.textContent = message || '';
    el.classList.toggle('is-error', Boolean(isError));
  }

  function hideImportSummary() {
    var summary = document.getElementById('importSummary');
    var tableWrap = document.getElementById('shiftTableWrap');
    var clearBtn = document.getElementById('clearImport');
    if (summary) summary.hidden = true;
    if (tableWrap) tableWrap.hidden = true;
    if (clearBtn) clearBtn.hidden = true;
  }

  function renderImportSummary(parsed) {
    var summary = document.getElementById('importSummary');
    var text = document.getElementById('importSummaryText');
    var warnings = document.getElementById('importWarnings');
    var tableWrap = document.getElementById('shiftTableWrap');
    var body = document.getElementById('shiftTableBody');
    var clearBtn = document.getElementById('clearImport');
    if (!summary || !text || !warnings || !body) return;

    var ignoredCount = parsed.ignored ? parsed.ignored.length : 0;
    text.textContent = 'Arquivo ' + parsed.fileName + ': ' + parsed.valid.length +
      (parsed.valid.length === 1 ? ' turno válido' : ' turnos válidos') +
      (ignoredCount ? ', ' + ignoredCount + (ignoredCount === 1 ? ' linha ignorada.' : ' linhas ignoradas.') : '.');

    warnings.innerHTML = '';
    (parsed.ignored || []).forEach(function (item) {
      var li = document.createElement('li');
      li.textContent = 'Linha ' + item.line + ' (' + item.label + '): ' + item.reason;
      warnings.appendChild(li);
    });

    body.innerHTML = '';
    if (parsed.valid.length > 1) {
      parsed.valid.forEach(function (row) {
        var tr = document.createElement('tr');
        if (parsed.consolidated.worstShift && parsed.consolidated.worstShift.line === row.line) {
          tr.className = 'worst-shift';
        }
        tr.innerHTML = '<td></td><td class="num" data-col="oee"></td><td class="num" data-col="availability"></td><td class="num" data-col="performance"></td><td class="num" data-col="quality"></td><td class="num" data-col="loss"></td>';
        tr.children[0].textContent = row.label;
        tr.children[1].textContent = engine.formatPercent(row.result.oee);
        tr.children[2].textContent = engine.formatPercent(row.result.availability);
        tr.children[3].textContent = engine.formatPercent(row.result.performance);
        tr.children[4].textContent = engine.formatPercent(row.result.quality);
        tr.children[5].textContent = engine.formatBRL(row.result.totalCostShift);
        body.appendChild(tr);
      });
      tableWrap.hidden = false;
    } else {
      tableWrap.hidden = true;
    }

    summary.hidden = false;
    if (clearBtn) clearBtn.hidden = false;
  }

  function fillFormFromResult(result) {
    var v = result.values;
    fields.plannedMinutes.value = String(v.plannedMinutes);
    fields.downtimeMinutes.value = String(v.downtimeMinutes);
    fields.idealCycleSeconds.value = String(v.idealCycleSeconds);
    fields.totalUnits.value = String(v.totalUnits);
    fields.goodUnits.value = String(v.goodUnits);
    fields.scrapUnits.value = String(v.scrapUnits);
    fields.costPerHour.value = String(v.costPerHour).replace('.', ',');
    fields.shiftsPerMonth.value = String(v.shiftsPerMonth);
    lastEditedUnits = 'good';
    updateCycleReadout();
  }

  function applyImport(parsed) {
    lastImport = parsed;
    renderImportSummary(parsed);
    if (parsed.valid.length === 1) {
      importMode = false;
      fillFormFromResult(parsed.valid[0].result);
      calculate(true);
      setImportStatus('Planilha lida no navegador. O turno válido preencheu o formulário.', false);
    } else {
      importMode = true;
      clearErrors();
      renderResult(parsed.consolidated);
      setImportStatus('Período consolidado com OEE ponderado. Use Limpar importação para voltar ao modo manual.', false);
    }
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function downloadBlob(filename, blob) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function clearImportMode() {
    importMode = false;
    lastImport = null;
    hideImportSummary();
    setImportStatus('', false);
    var fileInput = document.getElementById('importFile');
    if (fileInput) fileInput.value = '';
  }

  function calculate(showErrors) {
    if (importMode) return;
    updateCycleReadout();
    var raw = rawValues();
    var allBlank = Object.keys(raw).every(function (key) {
      return String(raw[key] || '').trim() === '';
    });
    if (allBlank) {
      clearErrors();
      renderEmpty();
      return;
    }

    var result = engine.calculateOee(raw);
    if (!result.ok) {
      lastResult = null;
      results.hidden = true;
      emptyState.hidden = false;
      if (showErrors) {
        Object.keys(errors).forEach(function (name) {
          var filled = String(raw[name] || '').trim() !== '';
          setFieldState(name, filled ? (result.errors[name] || '') : '');
        });
        var anyFilledError = Object.keys(errors).some(function (name) {
          return Boolean(errors[name].textContent);
        });
        formStatus.textContent = anyFilledError ? result.errors.form : '';
      }
      return;
    }

    clearErrors();
    renderResult(result);
  }

  function fillExample() {
    clearImportMode();
    var example = engine.EXAMPLE_INPUT;
    fields.plannedMinutes.value = String(example.plannedMinutes);
    fields.downtimeMinutes.value = String(example.downtimeMinutes);
    fields.idealCycleSeconds.value = String(example.idealCycleSeconds);
    fields.totalUnits.value = String(example.totalUnits);
    fields.goodUnits.value = String(example.goodUnits);
    fields.scrapUnits.value = String(example.scrapUnits);
    fields.costPerHour.value = String(example.costPerHour).replace('.', ',');
    fields.shiftsPerMonth.value = String(example.shiftsPerMonth);
    lastEditedUnits = 'good';
    calculate(true);
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function clearForm() {
    clearImportMode();
    form.reset();
    lastEditedUnits = 'good';
    updateCycleReadout();
    clearErrors();
    renderEmpty();
    fields.plannedMinutes.focus();
  }

  function copySummary() {
    if (!lastResult) {
      copyStatus.textContent = 'Calcule um turno válido antes de copiar o diagnóstico.';
      return;
    }
    var text = importer && lastResult.mode === 'consolidated'
      ? importer.buildConsolidatedDiagnosisText(lastResult, lastImport)
      : engine.buildDiagnosisText(lastResult);
    function ok() {
      copyStatus.textContent = 'Resumo copiado. Cole no WhatsApp, e-mail ou ata de reunião.';
    }
    function fail() {
      copyStatus.textContent = 'Não foi possível copiar automaticamente. Selecione o texto e copie manualmente.';
      window.prompt('Copie o resumo do diagnóstico:', text);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok).catch(fail);
    } else {
      fail();
    }
  }

  form.addEventListener('input', function (event) {
    if (importMode) {
      clearImportMode();
    }
    var id = event.target && event.target.id;
    if (id === 'goodUnits') {
      lastEditedUnits = 'good';
      syncComplement('good');
    } else if (id === 'scrapUnits') {
      lastEditedUnits = 'scrap';
      syncComplement('scrap');
    } else if (id === 'totalUnits') {
      syncComplement('total');
    }
    calculate(true);
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var result = engine.calculateOee(rawValues());
    if (!result.ok) {
      Object.keys(errors).forEach(function (name) {
        setFieldState(name, result.errors[name] || '');
      });
      formStatus.textContent = result.errors.form;
      lastResult = null;
      results.hidden = true;
      emptyState.hidden = false;
      return;
    }
    calculate(true);
  });

  document.getElementById('loadExample').addEventListener('click', fillExample);
  document.getElementById('clearForm').addEventListener('click', clearForm);
  document.getElementById('copySummary').addEventListener('click', copySummary);
  document.getElementById('printReport').addEventListener('click', function () {
    if (!lastResult) {
      copyStatus.textContent = 'Calcule um turno válido antes de imprimir ou salvar em PDF.';
      return;
    }
    window.print();
  });

  var toggle = document.getElementById('menuToggle');
  var links = document.getElementById('navLinks');
  if (toggle && links) {
    toggle.addEventListener('click', function () {
      var open = links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? '✕' : '☰';
    });
    links.querySelectorAll('a').forEach(function (anchor) {
      anchor.addEventListener('click', function () {
        links.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.textContent = '☰';
      });
    });
  }

  if (importer) {
    document.getElementById('downloadCsvTemplate').addEventListener('click', function () {
      downloadBlob('modelo-oee-jbprocess.csv', new Blob([importer.buildTemplateCsv()], { type: 'text/csv;charset=utf-8' }));
    });
    document.getElementById('downloadXlsxTemplate').addEventListener('click', function () {
      downloadBlob(
        'modelo-oee-jbprocess.xlsx',
        new Blob([importer.buildTemplateXlsx()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      );
    });
    document.getElementById('clearImport').addEventListener('click', function () {
      clearForm();
    });
    document.getElementById('importFile').addEventListener('change', function (event) {
      var file = event.target.files && event.target.files[0];
      if (!file) return;
      setImportStatus('Lendo ' + file.name + ' no navegador…', false);
      importer.parseFile(file).then(function (parsed) {
        if (!parsed.ok) {
          lastImport = parsed;
          hideImportSummary();
          if (parsed.ignored && parsed.ignored.length) {
            renderImportSummary({
              fileName: file.name,
              valid: [],
              ignored: parsed.ignored,
              consolidated: null
            });
            document.getElementById('importSummaryText').textContent = 'Arquivo ' + file.name + ': nenhuma linha válida.';
          }
          setImportStatus(parsed.error, true);
          return;
        }
        applyImport(parsed);
      }).catch(function () {
        setImportStatus('Não foi possível ler o arquivo no navegador. Tente novamente com o modelo .csv ou .xlsx.', true);
      });
    });
  }

  updateCycleReadout();
  renderEmpty();
})();
