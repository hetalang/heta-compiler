function gcd(left, right) {
  while (right !== 0n) {
    [left, right] = [right, left % right];
  }
  return left < 0n ? -left : left;
}

function normalize(row) {
  const divisor = row.reduce(gcd, 0n);
  return divisor > 1n ? row.map((value) => value / divisor) : row;
}

function processRows(process, recordIndices) {
  const groups = new Map();
  for (const {targetObj, stoichiometry} of process.actors) {
    if (!recordIndices.has(targetObj) || stoichiometry === 0) continue;
    const [mantissa, exponent = '0'] = String(stoichiometry).split('e');
    const [whole, fraction = ''] = mantissa.split('.');
    // For a generic Process, concentration rates acquire a volume factor
    // in the amount equations. Require cancellation for each such factor.
    const volume = process.className === 'Process' && targetObj.instanceOf('Species') && !targetObj.isAmount
      ? targetObj.compartment
      : undefined;
    if (!groups.has(volume)) groups.set(volume, []);
    groups.get(volume).push({
      column: recordIndices.get(targetObj),
      coefficient: BigInt(whole + fraction),
      power: Number(exponent) - fraction.length
    });
  }
  return Array.from(groups.values(), (terms) => {
    // Scale to integers before summing repeated actors.
    const scale = terms.reduce((minimum, {power}) => Math.min(minimum, power), 0);
    const row = Array(recordIndices.size).fill(0n);
    for (const {column, coefficient, power} of terms) {
      row[column] += coefficient * 10n ** BigInt(power - scale);
    }
    return normalize(row);
  });
}

// The rows are the transposed stoichiometric matrix. Integer elimination
// preserves its kernel and avoids numerical rank or cancellation thresholds.
function conservationBasis(rows, width) {
  const pivots = new Set();
  for (let column = 0; column < width; column++) {
    const index = rows.findIndex((row, i) => i >= pivots.size && row[column] !== 0n);
    if (index === -1) continue;
    const rank = pivots.size;
    [rows[rank], rows[index]] = [rows[index], rows[rank]];
    const pivot = rows[rank];
    pivots.add(column);
    for (let i = 0; i < rows.length; i++) {
      if (i === rank || rows[i][column] === 0n) continue;
      const factor = rows[i][column];
      rows[i] = normalize(rows[i].map((value, j) => value * pivot[column] - factor * pivot[j]));
    }
  }

  const equations = [...pivots].map((column, i) => [column, rows[i]]);
  const basis = [];
  for (let free = 0; free < width; free++) {
    if (pivots.has(free)) continue;
    let scale = 1n;
    for (const [column, row] of equations) {
      if (row[free] === 0n) continue;
      const denominator = gcd(row[column], 0n) / gcd(row[column], row[free]);
      scale = scale / gcd(scale, denominator) * denominator;
    }
    const coefficients = Array(width).fill(0n);
    coefficients[free] = scale;
    for (const [column, row] of equations) {
      coefficients[column] = -row[free] * scale / row[column];
    }
    const normalized = normalize(coefficients);
    const sign = normalized.find((value) => value !== 0n) < 0n ? -1n : 1n;
    basis.push(normalized.map((value) => value * sign));
  }
  return basis;
}

function formatLaw(terms) {
  return terms.map(({id, compartment, coefficient}, index) => {
    const negative = coefficient.startsWith('-');
    const magnitude = negative ? coefficient.slice(1) : coefficient;
    const prefix = index === 0 ? (negative ? '-' : '') : (negative ? ' - ' : ' + ');
    const quantity = compartment ? `${id} * ${compartment}` : id;
    return prefix + (magnitude === '1' ? quantity : `${magnitude} * ${quantity}`);
  }).join('') + ' = const';
}

function reportM007({container, logger}, {description = 'Stoichiometric conservation laws', questions = []}) {
  const list = [];
  for (const [space, namespace] of container.namespaceStorage) {
    if (namespace.isAbstract) continue;
    const records = namespace.selectByInstanceOf('Record').filter((record) => record.isDynamic);
    const indices = new Map(records.map((record, index) => [record, index]));
    const rows = namespace.selectByInstanceOf('Process')
      .flatMap((process) => processRows(process, indices))
      .filter((row) => row.some((value) => value !== 0n));
    const laws = conservationBasis(rows, records.length).map((coefficients) => {
      const terms = records.flatMap((record, index) => {
        const coefficient = coefficients[index];
        if (coefficient === 0n) return [];
        const term = {id: record.id, coefficient: String(coefficient)};
        if (record.instanceOf('Species') && !record.isAmount) term.compartment = record.compartment;
        return [term];
      });
      return {expression: formatLaw(terms), terms};
    });
    list.push({space, laws});
  }

  const rows = list.flatMap(({space, laws}) => [
    `${space}:`,
    ...(laws.length ? laws.map(({expression}) => `  ${expression}`) : ['  No linear conservation laws found.'])
  ]);
  const details = [
    'Laws apply to process-driven states between events and hold independently of compartment volumes. Species are expressed as amounts.',
    ...(rows.length ? rows : ['No concrete namespaces.'])
  ].join('\n');
  const summary = [...questions.map((question) => `- ${question}`), details].join('\n');
  logger.info(`[M007] ${description}: MANUAL\n${summary}`,
    {auditCode: 'M007', description, status: 'manual', questions, summary, details, list});
}

module.exports = reportM007;
