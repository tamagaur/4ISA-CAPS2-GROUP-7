export const buildCvVerification = (series, firstSalePeriod, cohortPeriod) => {
  const validPeriod = (period) => /^\d{4}-(0[1-9]|1[0-2])$/.test(period || '');
  if (!Array.isArray(series) || !validPeriod(firstSalePeriod)
    || !validPeriod(cohortPeriod) || firstSalePeriod > cohortPeriod) return null;

  const expectedPeriods = [];
  let [year, month] = firstSalePeriod.split('-').map(Number);
  while (`${year}-${String(month).padStart(2, '0')}` <= cohortPeriod) {
    expectedPeriods.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) {
      year += 1;
      month = 1;
    }
  }

  const reported = new Map(series.map((point) => [point.period, point]));
  const rows = expectedPeriods.map((period) => {
    const point = reported.get(period);
    const quantity = Number.isFinite(point?.quantity)
      ? point.quantity
      : ['no_sale', 'outside_product_lifespan'].includes(point?.reason) ? 0 : null;
    return { period, quantity, reason: point?.reason || (point ? null : 'missing_from_series') };
  });
  const complete = rows.every((row) => row.reason !== 'missing_from_series');
  const values = rows.filter((row) => row.quantity != null).map((row) => row.quantity);
  const mean = complete && values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  const sampleStandardDeviation = complete && values.length > 1
    ? Math.sqrt(values.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / (values.length - 1))
    : null;

  return {
    rows,
    complete,
    knownMonths: values.length,
    mean,
    sampleStandardDeviation,
    cv: sampleStandardDeviation != null && mean > 0 ? sampleStandardDeviation / mean : null,
  };
};
