/**
 * Importação client-side de planilhas CSV/XLSX para a Calculadora de OEE.
 * Sem rede e sem dependência externa: CSV em texto e XLSX via ZIP + XML.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./oee-engine.js'));
  } else {
    root.OeeImport = factory(root.OeeEngine);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (engine) {
  'use strict';

  var TEMPLATE_HEADERS = [
    'turno',
    'tempo_planejado_min',
    'paradas_min',
    'ciclo_ideal_seg',
    'producao_total',
    'refugo',
    'custo_hora',
    'turnos_mes'
  ];

  var TEMPLATE_ROWS = [
    ['Turno A', 480, 47, 12, 1800, 90, '850,00', 44],
    ['Turno B', 480, 32, 12, 1920, 64, '850,00', 44],
    ['Turno C', 480, 55, 12, '1.740', 110, '850,00', 44]
  ];

  var HEADER_ALIASES = {
    turno: ['turno', 'shift', 'periodo', 'dia', 'data', 'id', 'nome'],
    plannedMinutes: [
      'tempo_planejado_min', 'tempo_planejado', 'tempoplanejado', 'planned_minutes',
      'planned_time', 'plannedtime', 'tempo_planejado_de_producao', 'loading_time'
    ],
    downtimeMinutes: [
      'paradas_min', 'paradas', 'tempo_paradas', 'downtime', 'downtime_min',
      'downtime_minutes', 'paradas_nao_planejadas', 'unplanned_downtime'
    ],
    idealCycleSeconds: [
      'ciclo_ideal_seg', 'ciclo_ideal', 'ciclo', 'ideal_cycle', 'ideal_cycle_seconds',
      'idealcyclesec', 'tempo_de_ciclo_ideal', 'cycle_time', 'cycletime'
    ],
    totalUnits: [
      'producao_total', 'producao', 'total_units', 'totalunits', 'total_count',
      'quantidade_total', 'pecas_produzidas', 'produced'
    ],
    scrapUnits: [
      'refugo', 'scrap', 'defeitos', 'unidades_defeituosas', 'rejects', 'refugo_un'
    ],
    goodUnits: [
      'unidades_boas', 'boas', 'good_units', 'goodunits', 'good_count', 'pecas_boas'
    ],
    costPerHour: [
      'custo_hora', 'custo_por_hora', 'custo', 'cost_per_hour', 'costperhour',
      'hourly_cost', 'custo_hora_rs'
    ],
    shiftsPerMonth: [
      'turnos_mes', 'turnos_por_mes', 'shifts_per_month', 'shiftspermonth', 'turnos'
    ]
  };

  var REQUIRED_FIELDS = [
    'plannedMinutes',
    'downtimeMinutes',
    'idealCycleSeconds',
    'totalUnits',
    'costPerHour'
  ];

  var FIELD_LABELS = {
    plannedMinutes: 'tempo_planejado_min',
    downtimeMinutes: 'paradas_min',
    idealCycleSeconds: 'ciclo_ideal_seg',
    totalUnits: 'producao_total',
    scrapUnits: 'refugo',
    goodUnits: 'unidades_boas',
    costPerHour: 'custo_hora',
    shiftsPerMonth: 'turnos_mes',
    turno: 'turno'
  };

  function normalizeHeader(value) {
    return String(value == null ? '' : value)
      .replace(/^\uFEFF/, '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function mapHeaders(headers) {
    var mapped = {};
    var normalized = headers.map(normalizeHeader);
    Object.keys(HEADER_ALIASES).forEach(function (field) {
      var aliases = HEADER_ALIASES[field];
      for (var i = 0; i < normalized.length; i += 1) {
        if (aliases.indexOf(normalized[i]) !== -1) {
          mapped[field] = i;
          break;
        }
      }
    });
    return mapped;
  }

  function missingColumns(mapped) {
    var missing = REQUIRED_FIELDS.filter(function (field) {
      return mapped[field] == null;
    }).map(function (field) {
      return FIELD_LABELS[field];
    });
    if (mapped.scrapUnits == null && mapped.goodUnits == null) {
      missing.push('refugo ou unidades_boas');
    }
    return missing;
  }

  function decodeText(buffer) {
    var bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      bytes = bytes.subarray(3);
    }
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8').decode(bytes);
    }
    return Buffer.from(bytes).toString('utf8');
  }

  function detectDelimiter(text) {
    var lines = String(text).replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
    var sample = '';
    for (var i = 0; i < lines.length; i += 1) {
      if (lines[i].trim()) {
        sample = lines[i];
        break;
      }
    }
    var commas = 0;
    var semis = 0;
    var inQuotes = false;
    for (var j = 0; j < sample.length; j += 1) {
      var ch = sample[j];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === ',') commas += 1;
      else if (!inQuotes && ch === ';') semis += 1;
    }
    return semis > commas ? ';' : ',';
  }

  function parseCsvRows(text, delimiter) {
    var rows = [];
    var row = [];
    var cell = '';
    var inQuotes = false;
    var source = String(text).replace(/^\uFEFF/, '');
    for (var i = 0; i < source.length; i += 1) {
      var ch = source[i];
      var next = source[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cell += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(cell);
        cell = '';
      } else if (ch === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else if (ch !== '\r') {
        cell += ch;
      }
    }
    if (cell !== '' || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter(function (item) {
      return item.some(function (value) { return String(value).trim() !== ''; });
    });
  }

  function cellValue(row, index) {
    if (index == null || index < 0 || index >= row.length) return '';
    return row[index];
  }

  function rowToInput(row, mapped, lineNumber) {
    var raw = {
      label: String(cellValue(row, mapped.turno) || ('Linha ' + lineNumber)).trim(),
      plannedMinutes: cellValue(row, mapped.plannedMinutes),
      downtimeMinutes: cellValue(row, mapped.downtimeMinutes),
      idealCycleSeconds: cellValue(row, mapped.idealCycleSeconds),
      totalUnits: cellValue(row, mapped.totalUnits),
      scrapUnits: cellValue(row, mapped.scrapUnits),
      goodUnits: cellValue(row, mapped.goodUnits),
      costPerHour: cellValue(row, mapped.costPerHour),
      shiftsPerMonth: mapped.shiftsPerMonth == null || String(cellValue(row, mapped.shiftsPerMonth)).trim() === ''
        ? 22
        : cellValue(row, mapped.shiftsPerMonth)
    };
    return raw;
  }

  function interpretTable(table, sourceName) {
    if (!table.length) {
      return { ok: false, error: 'O arquivo está vazio. Use o modelo com cabeçalho e pelo menos um turno.' };
    }
    var mapped = mapHeaders(table[0]);
    var missing = missingColumns(mapped);
    if (missing.length) {
      return {
        ok: false,
        error: 'A planilha não tem as colunas mínimas. Faltou: ' + missing.join(', ') + '. Baixe o modelo e mantenha o cabeçalho.'
      };
    }

    var valid = [];
    var ignored = [];
    for (var i = 1; i < table.length; i += 1) {
      var lineNumber = i + 1;
      var raw = rowToInput(table[i], mapped, lineNumber);
      var result = engine.calculateOee(raw);
      if (!result.ok) {
        var reasons = Object.keys(result.errors)
          .filter(function (key) { return key !== 'form' && result.errors[key]; })
          .map(function (key) { return result.errors[key]; });
        ignored.push({
          line: lineNumber,
          label: raw.label,
          reason: reasons[0] || 'Dados inválidos nesta linha.'
        });
      } else {
        valid.push({
          line: lineNumber,
          label: raw.label,
          input: result.values,
          result: result
        });
      }
    }

    if (!valid.length) {
      return {
        ok: false,
        error: 'Nenhuma linha válida foi encontrada. Revise os números de cada turno e tente de novo.',
        ignored: ignored
      };
    }

    return {
      ok: true,
      fileName: sourceName || '',
      valid: valid,
      ignored: ignored,
      consolidated: consolidateShifts(valid)
    };
  }

  function parseCsv(text, sourceName) {
    var delimiter = detectDelimiter(text);
    var table = parseCsvRows(text, delimiter);
    var parsed = interpretTable(table, sourceName);
    parsed.delimiter = delimiter;
    parsed.format = 'csv';
    return parsed;
  }

  function consolidateShifts(validRows) {
    if (!validRows || !validRows.length) {
      return { ok: false, error: 'Não há turnos válidos para consolidar.' };
    }
    if (validRows.length === 1) {
      var single = validRows[0].result;
      single.mode = 'single';
      single.shiftCount = 1;
      single.shifts = validRows;
      return single;
    }

    var sumPlanned = 0;
    var sumOperating = 0;
    var sumIdealMinutes = 0;
    var sumGood = 0;
    var sumTotal = 0;
    var sumScrap = 0;
    var sumAvailCost = 0;
    var sumPerfCost = 0;
    var sumQualCost = 0;
    var sumAvailMin = 0;
    var sumPerfMin = 0;
    var sumQualMin = 0;
    var sumShiftsMonth = 0;
    var worst = validRows[0];
    var performanceAboveIdeal = false;

    validRows.forEach(function (row) {
      var result = row.result;
      sumPlanned += result.values.plannedMinutes;
      sumOperating += result.operatingMinutes;
      sumIdealMinutes += (result.values.totalUnits * result.values.idealCycleSeconds) / 60;
      sumGood += result.values.goodUnits;
      sumTotal += result.values.totalUnits;
      sumScrap += result.values.scrapUnits;
      sumAvailCost += result.losses.disponibilidade.costShift;
      sumPerfCost += result.losses.performance.costShift;
      sumQualCost += result.losses.qualidade.costShift;
      sumAvailMin += result.losses.disponibilidade.minutes;
      sumPerfMin += result.losses.performance.minutes;
      sumQualMin += result.losses.qualidade.minutes;
      sumShiftsMonth += result.values.shiftsPerMonth;
      if (result.performanceAboveIdeal) performanceAboveIdeal = true;
      if (result.totalCostShift > worst.result.totalCostShift) worst = row;
    });

    var availability = sumOperating / sumPlanned;
    var performance = sumIdealMinutes / sumOperating;
    var quality = sumGood / sumTotal;
    var oee = availability * performance * quality;
    var shiftsPerMonth = sumShiftsMonth / validRows.length;
    var totalCostPeriod = sumAvailCost + sumPerfCost + sumQualCost;
    var avgCostShift = totalCostPeriod / validRows.length;
    var totalCostMonth = avgCostShift * shiftsPerMonth;

    var losses = {
      disponibilidade: {
        id: 'disponibilidade',
        label: 'Disponibilidade',
        minutes: sumAvailMin,
        costShift: sumAvailCost,
        costMonth: (sumAvailCost / validRows.length) * shiftsPerMonth,
        ratio: availability
      },
      performance: {
        id: 'performance',
        label: 'Performance',
        minutes: sumPerfMin,
        costShift: sumPerfCost,
        costMonth: (sumPerfCost / validRows.length) * shiftsPerMonth,
        ratio: performance
      },
      qualidade: {
        id: 'qualidade',
        label: 'Qualidade',
        minutes: sumQualMin,
        costShift: sumQualCost,
        costMonth: (sumQualCost / validRows.length) * shiftsPerMonth,
        ratio: quality
      }
    };

    var ranking = [
      { id: 'disponibilidade', cost: sumAvailCost, ratio: availability },
      { id: 'performance', cost: sumPerfCost, ratio: performance },
      { id: 'qualidade', cost: sumQualCost, ratio: quality }
    ].sort(function (a, b) {
      if (Math.abs(b.cost - a.cost) > 0.005) return b.cost - a.cost;
      return a.ratio - b.ratio;
    });

    return {
      ok: true,
      mode: 'consolidated',
      shiftCount: validRows.length,
      shifts: validRows,
      worstShift: worst,
      values: {
        plannedMinutes: sumPlanned,
        downtimeMinutes: sumAvailMin,
        idealCycleSeconds: NaN,
        totalUnits: sumTotal,
        goodUnits: sumGood,
        scrapUnits: sumScrap,
        costPerHour: NaN,
        shiftsPerMonth: shiftsPerMonth
      },
      operatingMinutes: sumOperating,
      piecesPerMinute: NaN,
      availability: availability,
      performance: performance,
      quality: quality,
      oee: oee,
      performanceAboveIdeal: performanceAboveIdeal || performance > 1 + 1e-12,
      performanceWarning: (performanceAboveIdeal || performance > 1 + 1e-12)
        ? 'A Performance consolidada passou de 100%. Isso costuma indicar tempo de ciclo ideal descalibrado em um ou mais turnos. O cálculo foi mantido.'
        : '',
      band: engine.classifyOee(oee),
      bandNote: engine.BAND_NOTE,
      losses: losses,
      totalCostShift: totalCostPeriod,
      totalCostMonth: totalCostMonth,
      bottleneck: {
        id: ranking[0].id,
        label: ranking[0].id === 'disponibilidade' ? 'Disponibilidade' : ranking[0].id === 'performance' ? 'Performance' : 'Qualidade',
        costShift: ranking[0].cost,
        tied: false,
        tiedIds: [ranking[0].id]
      },
      recommendations: engine.RECOMMENDATIONS[ranking[0].id].slice()
    };
  }

  function crc32(bytes) {
    var table = crc32.table;
    if (!table) {
      table = new Uint32Array(256);
      for (var i = 0; i < 256; i += 1) {
        var c = i;
        for (var k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        table[i] = c >>> 0;
      }
      crc32.table = table;
    }
    var crc = 0xffffffff;
    for (var j = 0; j < bytes.length; j += 1) {
      crc = table[(crc ^ bytes[j]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8(text) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
    return Uint8Array.from(Buffer.from(String(text), 'utf8'));
  }

  function concatBytes(parts) {
    var total = parts.reduce(function (sum, part) { return sum + part.length; }, 0);
    var out = new Uint8Array(total);
    var offset = 0;
    parts.forEach(function (part) {
      out.set(part, offset);
      offset += part.length;
    });
    return out;
  }

  function u16(value) {
    return Uint8Array.of(value & 255, (value >>> 8) & 255);
  }

  function u32(value) {
    return Uint8Array.of(value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255);
  }

  function zipStore(files) {
    var locals = [];
    var centrals = [];
    var offset = 0;
    files.forEach(function (file) {
      var name = encodeUtf8(file.name);
      var data = typeof file.data === 'string' ? encodeUtf8(file.data) : file.data;
      var crc = crc32(data);
      var local = concatBytes([
        u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0),
        name, data
      ]);
      var central = concatBytes([
        u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0),
        u16(0), u16(0), u16(0), u32(0), u32(offset), name
      ]);
      locals.push(local);
      centrals.push(central);
      offset += local.length;
    });
    var centralDir = concatBytes(centrals);
    var end = concatBytes([
      u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(centralDir.length), u32(offset), u16(0)
    ]);
    return concatBytes(locals.concat([centralDir, end]));
  }

  function xmlEscape(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function colName(index) {
    var name = '';
    var n = index + 1;
    while (n > 0) {
      var rem = (n - 1) % 26;
      name = String.fromCharCode(65 + rem) + name;
      n = Math.floor((n - 1) / 26);
    }
    return name;
  }

  function buildTemplateCsv() {
    var lines = [TEMPLATE_HEADERS.join(';')];
    TEMPLATE_ROWS.forEach(function (row) {
      lines.push(row.map(function (value) {
        var text = String(value);
        return /[;"\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
      }).join(';'));
    });
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  function buildTemplateXlsx() {
    var rowsXml = [];
    var allRows = [TEMPLATE_HEADERS].concat(TEMPLATE_ROWS);
    allRows.forEach(function (row, rowIndex) {
      var cells = row.map(function (value, colIndex) {
        var ref = colName(colIndex) + (rowIndex + 1);
        if (rowIndex === 0 || typeof value === 'string') {
          return '<c r="' + ref + '" t="inlineStr"><is><t>' + xmlEscape(value) + '</t></is></c>';
        }
        return '<c r="' + ref + '"><v>' + value + '</v></c>';
      }).join('');
      rowsXml.push('<row r="' + (rowIndex + 1) + '">' + cells + '</row>');
    });

    var sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
      rowsXml.join('') + '</sheetData></worksheet>';

    return zipStore([
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Turnos" sheetId="1" r:id="rId1"/></sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
      { name: 'xl/worksheets/sheet1.xml', data: sheet }
    ]);
  }

  function readU16(view, offset) { return view.getUint16(offset, true); }
  function readU32(view, offset) { return view.getUint32(offset, true); }

  function findEocd(bytes) {
    for (var i = bytes.length - 22; i >= 0; i -= 1) {
      if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
        return i;
      }
    }
    return -1;
  }

  function inflateRaw(bytes) {
    if (typeof process !== 'undefined' && process.versions && process.versions.node) {
      var zlib = require('zlib');
      return Promise.resolve(new Uint8Array(zlib.inflateRawSync(Buffer.from(bytes))));
    }
    if (typeof DecompressionStream === 'undefined') {
      return Promise.reject(new Error('Este navegador não consegue descompactar o .xlsx. Salve a planilha como .csv e importe novamente.'));
    }
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).arrayBuffer().then(function (buffer) {
      return new Uint8Array(buffer);
    });
  }

  function unzip(buffer) {
    var bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var eocd = findEocd(bytes);
    if (eocd < 0) return Promise.reject(new Error('O arquivo .xlsx está corrompido ou não é uma planilha Excel válida.'));
    var entries = readU16(view, eocd + 10);
    var centralOffset = readU32(view, eocd + 16);
    var files = {};
    var jobs = [];
    var cursor = centralOffset;
    for (var i = 0; i < entries; i += 1) {
      if (readU32(view, cursor) !== 0x02014b50) {
        return Promise.reject(new Error('Não foi possível ler a estrutura do arquivo .xlsx.'));
      }
      var method = readU16(view, cursor + 10);
      var compressed = readU32(view, cursor + 20);
      var nameLen = readU16(view, cursor + 28);
      var extraLen = readU16(view, cursor + 30);
      var commentLen = readU16(view, cursor + 32);
      var localOffset = readU32(view, cursor + 42);
      var name = decodeText(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
      var localNameLen = readU16(view, localOffset + 26);
      var localExtraLen = readU16(view, localOffset + 28);
      var dataStart = localOffset + 30 + localNameLen + localExtraLen;
      var payload = bytes.subarray(dataStart, dataStart + compressed);
      jobs.push({ name: name, method: method, payload: payload });
      cursor += 46 + nameLen + extraLen + commentLen;
    }

    return jobs.reduce(function (chain, job) {
      return chain.then(function () {
        if (job.method === 0) {
          files[job.name] = job.payload;
          return null;
        }
        if (job.method === 8) {
          return inflateRaw(job.payload).then(function (out) {
            files[job.name] = out;
          });
        }
        return Promise.reject(new Error('O arquivo .xlsx usa uma compactação não suportada. Salve como .csv e importe novamente.'));
      });
    }, Promise.resolve()).then(function () {
      return files;
    });
  }

  function xmlDecode(text) {
    return String(text)
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&');
  }

  function collectText(xml) {
    var texts = [];
    String(xml).replace(/<t\b[^>]*>([\s\S]*?)<\/t>/g, function (_, value) {
      texts.push(xmlDecode(value));
      return '';
    });
    return texts.join('');
  }

  function parseSharedStrings(xml) {
    if (!xml) return [];
    var items = [];
    String(xml).replace(/<si\b[^>]*>([\s\S]*?)<\/si>/g, function (_, body) {
      items.push(collectText(body));
      return '';
    });
    return items;
  }

  function colIndex(ref) {
    var letters = String(ref).replace(/[0-9]/g, '');
    var index = 0;
    for (var i = 0; i < letters.length; i += 1) {
      index = index * 26 + (letters.charCodeAt(i) - 64);
    }
    return index - 1;
  }

  function parseSheet(xml, shared) {
    var rows = [];
    String(xml).replace(/<row\b[^>]*>([\s\S]*?)<\/row>/g, function (_, body) {
      var row = [];
      body.replace(/<c\b([^>]*)\/>|<c\b([^>]*)>([\s\S]*?)<\/c>/g, function (match, emptyAttrs, attrs, inner) {
        var attr = emptyAttrs || attrs || '';
        var refMatch = /\br="([A-Z]+[0-9]+)"/.exec(attr);
        var typeMatch = /\bt="([^"]+)"/.exec(attr);
        var index = refMatch ? colIndex(refMatch[1]) : row.length;
        var type = typeMatch ? typeMatch[1] : '';
        var value = '';
        if (inner) {
          if (type === 'inlineStr') value = collectText(inner);
          else {
            var vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
            value = vMatch ? xmlDecode(vMatch[1]) : collectText(inner);
            if (type === 's') value = shared[Number(value)] || '';
          }
        }
        row[index] = value;
        return '';
      });
      rows.push(row.map(function (item) { return item == null ? '' : item; }));
      return '';
    });
    return rows.filter(function (row) {
      return row.some(function (value) { return String(value).trim() !== ''; });
    });
  }

  function firstSheetPath(files) {
    var names = Object.keys(files);
    var preferred = names.filter(function (name) {
      return /xl\/worksheets\/sheet1\.xml$/i.test(name);
    })[0];
    if (preferred) return preferred;
    return names.filter(function (name) {
      return /xl\/worksheets\/sheet[^/]*\.xml$/i.test(name);
    }).sort()[0];
  }

  function parseXlsx(buffer, sourceName) {
    return unzip(buffer).then(function (files) {
      var sheetPath = firstSheetPath(files);
      if (!sheetPath) {
        return { ok: false, error: 'O arquivo .xlsx não contém uma planilha legível.' };
      }
      var sharedXml = files['xl/sharedStrings.xml'] ? decodeText(files['xl/sharedStrings.xml']) : '';
      var sheetXml = decodeText(files[sheetPath]);
      var table = parseSheet(sheetXml, parseSharedStrings(sharedXml));
      var parsed = interpretTable(table, sourceName);
      parsed.format = 'xlsx';
      return parsed;
    }).catch(function (error) {
      return { ok: false, error: error && error.message ? error.message : 'Não foi possível ler o arquivo .xlsx.' };
    });
  }

  function parseFile(file) {
    var name = (file && file.name) || '';
    var lower = name.toLowerCase();
    if (lower.endsWith('.xls') && !lower.endsWith('.xlsx')) {
      return Promise.resolve({ ok: false, error: 'Arquivos .xls antigos não são suportados. Salve a planilha como .xlsx ou .csv.' });
    }
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
      return Promise.resolve({ ok: false, error: 'Envie um arquivo .csv ou .xlsx.' });
    }
    return file.arrayBuffer().then(function (buffer) {
      if (lower.endsWith('.csv')) return parseCsv(decodeText(buffer), name);
      return parseXlsx(buffer, name);
    });
  }

  function buildConsolidatedDiagnosisText(result, meta) {
    if (!result || !result.ok) return '';
    if (result.mode !== 'consolidated') return engine.buildDiagnosisText(result);
    var info = meta || {};
    var lines = [
      'Diagnóstico consolidado de OEE — JB Process & Tech',
      'https://jbprocesstech.com.br/calculadora-oee/',
      '',
      'Arquivo: ' + (info.fileName || 'planilha importada'),
      'Turnos válidos: ' + result.shiftCount,
      '',
      'Resultados consolidados (ponderados, sem média simples de percentuais)',
      '- Disponibilidade: ' + engine.formatPercent(result.availability),
      '- Performance: ' + engine.formatPercent(result.performance),
      '- Qualidade: ' + engine.formatPercent(result.quality),
      '- OEE: ' + engine.formatPercent(result.oee) + ' (' + result.band.label + ')',
      '',
      'Impacto financeiro do período',
      '- Disponibilidade: ' + engine.formatBRL(result.losses.disponibilidade.costShift),
      '- Performance: ' + engine.formatBRL(result.losses.performance.costShift),
      '- Qualidade: ' + engine.formatBRL(result.losses.qualidade.costShift),
      '- Total do período: ' + engine.formatBRL(result.totalCostShift),
      '- Projeção mensal: ' + engine.formatBRL(result.totalCostMonth),
      '',
      'Maior gargalo: ' + result.bottleneck.label,
      'Turno de maior perda: ' + (result.worstShift ? result.worstShift.label : '—'),
      'Recomendações práticas:'
    ];
    result.recommendations.forEach(function (item, index) {
      lines.push((index + 1) + '. ' + item);
    });
    lines.push('', result.bandNote);
    return lines.join('\n');
  }

  return {
    TEMPLATE_HEADERS: TEMPLATE_HEADERS,
    TEMPLATE_ROWS: TEMPLATE_ROWS,
    normalizeHeader: normalizeHeader,
    parseCsv: parseCsv,
    parseXlsx: parseXlsx,
    parseFile: parseFile,
    consolidateShifts: consolidateShifts,
    buildTemplateCsv: buildTemplateCsv,
    buildTemplateXlsx: buildTemplateXlsx,
    buildConsolidatedDiagnosisText: buildConsolidatedDiagnosisText,
    decodeText: decodeText
  };
});
