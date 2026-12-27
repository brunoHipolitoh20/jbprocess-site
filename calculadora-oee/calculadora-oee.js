(function () {
  'use strict';

  var engine = window.OeeEngine;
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
    document.getElementById('bottleneckText').textContent = result.bottleneck.tied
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
      var msg = 'Olá! Usei a Calculadora de OEE da JB Process & Tech e gostaria de conversar sobre um diagnóstico de processos.\n\n' + engine.buildDiagnosisText(result);
      wa.href = 'https://wa.me/5518996328579?text=' + encodeURIComponent(msg);
    }
  }

  function calculate(showErrors) {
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
    var text = engine.buildDiagnosisText(lastResult);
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

  var wa = document.querySelector('.whatsapp-float');
  if (wa) {
    var updateFloat = function () {
      var targets = Array.prototype.slice.call(document.querySelectorAll('.btn, .nav-cta'));
      wa.classList.toggle('is-hidden', targets.some(function (el) {
        var a = wa.getBoundingClientRect();
        var b = el.getBoundingClientRect();
        if (b.bottom < 0 || b.top > innerHeight) return false;
        return !(a.right < b.left - 8 || a.left > b.right + 8 || a.bottom < b.top - 8 || a.top > b.bottom + 8);
      }));
    };
    addEventListener('scroll', updateFloat, { passive: true });
    addEventListener('resize', updateFloat);
    updateFloat();
  }

  updateCycleReadout();
  renderEmpty();
})();
