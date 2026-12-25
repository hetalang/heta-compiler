const {normalize} = require('./stoichiometry');

// Phase I simplex for A*x = target, x >= 0. Start with one artificial
// variable per equation and maximize the negative sum of those variables.
function isFeasible(columns, target) {
  const rows = target.map((value, i) => {
    const sign = value < 0n ? -1n : 1n;
    return [
      ...columns.map((column) => column[i] * sign),
      ...target.map((_, j) => i === j ? 1n : 0n),
      value * sign
    ];
  });
  const rhs = columns.length + target.length;
  const basic = target.map((_, i) => columns.length + i);
  let objective = Array(rhs + 1).fill(0n);
  for (const row of rows) {
    for (let j = 0; j < columns.length; j++) objective[j] -= row[j];
    objective[rhs] -= row[rhs];
  }

  while (objective[rhs] < 0n) {
    const entering = objective.findIndex((value, j) => j < rhs && value < 0n);
    if (entering === -1) return false;
    let leaving = -1;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row[entering] <= 0n) continue;
      if (leaving === -1) {
        leaving = i;
        continue;
      }
      const previous = rows[leaving];
      const comparison = row[rhs] * previous[entering] - previous[rhs] * row[entering];
      // Bland's rule makes degenerate pivots deterministic and avoids cycling.
      if (comparison < 0n || (comparison === 0n && basic[i] < basic[leaving])) leaving = i;
    }
    if (leaving === -1) throw new Error('Unbounded phase I flux feasibility objective.');
    const pivot = rows[leaving];
    const eliminate = (row) => {
      const factor = row[entering];
      return factor === 0n ? row : normalize(row.map((value, j) => value * pivot[entering] - factor * pivot[j]));
    };
    for (let i = 0; i < rows.length; i++) {
      if (i !== leaving) rows[i] = eliminate(rows[i]);
    }
    objective = eliminate(objective);
    basic[leaving] = entering;
  }
  return true;
}

module.exports = isFeasible;
