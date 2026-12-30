(function () {
  'use strict';

  var engine = window.FiveSEngine;
  if (!engine) return;

  var form = document.getElementById('fiveSForm');
  var questionRoot = document.getElementById('questionRoot');
  var formStatus = document.getElementById('formStatus');
  var emptyState = document.getElementById('emptyState');
  var results = document.getElementById('results');
  var copyStatus = document.getElementById('copyStatus');
  var progressLabel = document.getElementById('progressLabel');
  var progressBar = document.getElementById('progressBar');
  var progressFill = progressBar ? progressBar.querySelector('i') : null;
  var lastResult = null;

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderQuestions() {
    var html = '';
    engine.SENSOS.forEach(function (senso) {
      html += '<section class="senso-block" id="senso-' + senso.id + '" aria-labelledby="title-' + senso.id + '">';
      html += '<h3 id="title-' + senso.id + '">' + senso.code + ' · ' + senso.name + ' — ' + senso.meaning + '</h3>';
      html += '<p class="senso-meta">Cinco itens do checklist de auditoria 5S. Escolha a nota que melhor descreve a área hoje.</p>';
      engine.QUESTIONS.filter(function (question) {
        return question.senso === senso.id;
      }).forEach(function (question) {
        html += '<div class="question" id="q-' + question.id + '" role="group" aria-labelledby="label-' + question.id + '">';
        html += '<p class="q-title" id="label-' + question.id + '"><span class="q-num">' + question.number + '.</span>' + escapeHtml(question.title) + '</p>';
        html += '<p class="criterion" id="crit-' + question.id + '">' + escapeHtml(question.criterion) + '</p>';
        html += '<div class="score-options" role="radiogroup" aria-labelledby="label-' + question.id + '" aria-describedby="crit-' + question.id + '">';
        engine.SCORE_SCALE.forEach(function (score) {
          var inputId = question.id + '-' + score.value;
          html += '<div class="score-option">';
          html += '<input type="radio" name="' + question.id + '" id="' + inputId + '" value="' + score.value + '">';
          html += '<label for="' + inputId + '"><strong>' + score.value + '</strong><span>' + escapeHtml(score.label) + '</span></label>';
          html += '</div>';
        });
        html += '</div></div>';
      });
      html += '</section>';
    });
    questionRoot.innerHTML = html;
  }

  function currentAnswers() {
    var answers = {};
    engine.QUESTIONS.forEach(function (question) {
      var checked = form.querySelector('input[name="' + question.id + '"]:checked');
      answers[question.id] = checked ? checked.value : '';
    });
    return answers;
  }

  function countAnswered(answers) {
    var count = 0;
    engine.QUESTIONS.forEach(function (question) {
      if (String(answers[question.id] || '').trim() !== '') count += 1;
    });
    return count;
  }

  function updateProgress(answered) {
    if (progressLabel) {
      progressLabel.textContent = answered + ' de ' + engine.TOTAL_ITEMS + ' perguntas respondidas';
    }
    if (progressBar && progressFill) {
      var ratio = answered / engine.TOTAL_ITEMS;
      progressFill.style.width = Math.round(ratio * 100) + '%';
      progressBar.setAttribute('aria-valuenow', String(answered));
    }
  }

  function setBar(id, ratio) {
    var bar = document.getElementById(id);
    if (!bar) return;
    var fill = bar.querySelector('i');
    var width = Math.max(0, Math.min(100, (ratio || 0) * 100));
    fill.style.width = width + '%';
    bar.setAttribute('aria-valuenow', String(Math.round((ratio || 0) * 1000) / 10));
  }

  function polarPoint(cx, cy, radius, index, total) {
    var angle = (-Math.PI / 2) + (index * 2 * Math.PI / total);
    return {
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle)
    };
  }

  function renderRadar(sensos) {
    var svg = document.getElementById('radarChart');
    if (!svg) return;
    var cx = 160;
    var cy = 150;
    var radius = 92;
    var levels = [0.25, 0.5, 0.75, 1];
    var html = '';

    levels.forEach(function (level) {
      var points = sensos.map(function (_, index) {
        var point = polarPoint(cx, cy, radius * level, index, sensos.length);
        return point.x.toFixed(1) + ',' + point.y.toFixed(1);
      }).join(' ');
      html += '<polygon class="radar-grid" points="' + points + '"></polygon>';
    });

    sensos.forEach(function (senso, index) {
      var axis = polarPoint(cx, cy, radius, index, sensos.length);
      html += '<line class="radar-axis" x1="' + cx + '" y1="' + cy + '" x2="' + axis.x.toFixed(1) + '" y2="' + axis.y.toFixed(1) + '"></line>';
      var label = polarPoint(cx, cy, radius + 28, index, sensos.length);
      html += '<text class="radar-label" x="' + label.x.toFixed(1) + '" y="' + label.y.toFixed(1) + '" text-anchor="middle" dominant-baseline="middle">' + senso.name + '</text>';
    });

    var area = sensos.map(function (senso, index) {
      var point = polarPoint(cx, cy, radius * senso.ratio, index, sensos.length);
      return point.x.toFixed(1) + ',' + point.y.toFixed(1);
    }).join(' ');
    html += '<polygon class="radar-area" points="' + area + '"></polygon>';
    svg.innerHTML = html;
    svg.setAttribute('aria-label', 'Gráfico radar da maturidade por senso: ' + sensos.map(function (senso) {
      return senso.name + ' ' + senso.percentLabel;
    }).join(', '));
  }

  function renderEmpty() {
    lastResult = null;
    results.hidden = true;
    emptyState.hidden = false;
    copyStatus.textContent = '';
  }

  function renderPrintAnswers(result) {
    var box = document.getElementById('printAnswers');
    if (!box) return;
    var html = '<h2>Notas registradas</h2><ol>';
    engine.QUESTIONS.forEach(function (question) {
      var score = result.answers[question.id];
      html += '<li>' + escapeHtml(question.title) + ' — ' + score + ' (' + engine.SCORE_SCALE[score].label + ')</li>';
    });
    html += '</ol>';
    box.innerHTML = html;
  }

  function renderResult(result) {
    lastResult = result;
    emptyState.hidden = true;
    results.hidden = false;

    document.getElementById('scoreValue').textContent = result.percentLabel;
    var bandEl = document.getElementById('maturityBand');
    bandEl.className = 'band ' + result.level.id;
    bandEl.textContent = result.level.label;
    document.getElementById('maturityDesc').textContent = result.level.description;
    document.getElementById('scoreNote').textContent = result.sum + ' de ' + result.max + ' pontos · senso mais frágil: ' + result.weakestSenso.name + ' (' + result.weakestSenso.percentLabel + ').';

    renderRadar(result.sensos);

    result.sensos.forEach(function (senso) {
      document.getElementById('sensoValue-' + senso.id).textContent = senso.percentLabel;
      setBar('bar-' + senso.id, senso.ratio);
      var row = document.getElementById('row-' + senso.id);
      row.querySelector('[data-col="score"]').textContent = senso.percentLabel + ' (' + senso.sum + '/' + senso.max + ')';
      row.querySelector('[data-col="level"]').textContent = senso.level.label;
    });

    document.getElementById('priorityText').textContent = result.priorities[0] && result.priorities[0].sustainment
      ? 'Todos os itens estão sustentados. As três ações abaixo servem para manter o padrão na rotina.'
      : 'As três ações abaixo vêm dos itens com menor nota. Em empate, entra primeiro o senso com menor pontuação.';

    var recs = document.getElementById('recs');
    recs.innerHTML = '';
    result.priorities.forEach(function (item) {
      var li = document.createElement('li');
      var title = item.number
        ? item.number + '. ' + item.sensoLabel + ' — ' + item.title + ' (nota ' + item.score + ' · ' + item.scoreLabel + ')'
        : item.sensoLabel + ' — ' + item.title;
      li.innerHTML = '<strong></strong> ';
      li.querySelector('strong').textContent = title;
      li.appendChild(document.createTextNode(item.action));
      recs.appendChild(li);
    });

    renderPrintAnswers(result);

    var wa = document.getElementById('ctaWhatsappResult');
    if (wa) {
      var msg = 'Olá! Usei o Diagnóstico de Maturidade 5S da JB Process & Tech e gostaria de conversar sobre um diagnóstico de processos.\n\n' + engine.buildSummaryText(result);
      wa.href = 'https://wa.me/5518996328579?text=' + encodeURIComponent(msg);
    }
  }

  function calculate(showErrors) {
    var answers = currentAnswers();
    var answered = countAnswered(answers);
    updateProgress(answered);
    if (!answered) {
      formStatus.textContent = '';
      renderEmpty();
      return;
    }

    var result = engine.calculateDiagnosis(answers);
    if (!result.ok) {
      lastResult = null;
      results.hidden = true;
      emptyState.hidden = false;
      if (showErrors) {
        formStatus.textContent = 'Responda as 25 perguntas para ver o diagnóstico. Faltam ' + result.missing.length + '.';
      } else {
        formStatus.textContent = '';
      }
      return;
    }

    formStatus.textContent = '';
    renderResult(result);
  }

  function fillExample() {
    engine.QUESTIONS.forEach(function (question) {
      var value = engine.EXAMPLE_ANSWERS[question.id];
      var input = form.querySelector('input[name="' + question.id + '"][value="' + value + '"]');
      if (input) input.checked = true;
    });
    calculate(true);
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function clearForm() {
    form.reset();
    formStatus.textContent = '';
    updateProgress(0);
    renderEmpty();
    var first = form.querySelector('input[type="radio"]');
    if (first) first.focus();
  }

  function copySummary() {
    if (!lastResult) {
      copyStatus.textContent = 'Responda as 25 perguntas antes de copiar o diagnóstico.';
      return;
    }
    var text = engine.buildSummaryText(lastResult);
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

  renderQuestions();

  form.addEventListener('change', function () {
    calculate(false);
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    calculate(true);
    if (lastResult) {
      results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  document.getElementById('loadExample').addEventListener('click', fillExample);
  document.getElementById('clearForm').addEventListener('click', clearForm);
  document.getElementById('copySummary').addEventListener('click', copySummary);
  document.getElementById('printReport').addEventListener('click', function () {
    if (!lastResult) {
      copyStatus.textContent = 'Responda as 25 perguntas antes de imprimir ou salvar em PDF.';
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

  updateProgress(0);
  renderEmpty();
})();
