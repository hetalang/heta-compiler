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

// Scale finite decimal coefficients to integers before summing repeated actors.
function integerStoichiometry(actors, recordIndices) {
  const terms = actors.map(({targetObj, stoichiometry}) => {
    const [mantissa, exponent = '0'] = String(stoichiometry).split('e');
    const [whole, fraction = ''] = mantissa.split('.');
    return {
      column: recordIndices.get(targetObj),
      coefficient: BigInt(whole + fraction),
      power: Number(exponent) - fraction.length
    };
  });
  const scale = terms.reduce((minimum, {power}) => Math.min(minimum, power), 0);
  const row = Array(recordIndices.size).fill(0n);
  for (const {column, coefficient, power} of terms) {
    row[column] += coefficient * 10n ** BigInt(power - scale);
  }
  return normalize(row);
}

module.exports = {gcd, normalize, integerStoichiometry};
