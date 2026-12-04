import React from 'react';
import { X } from 'lucide-react';
import Modal from './Modal';
import './CountQualityModal.css';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const number = (value) => (value == null ? '—' : Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 }));
const monthLabel = (period) => {
  if (!period) return 'date not recorded';
  return `${MONTHS[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}`;
};
const countDate = (period, date) => date ? `counted ${date}` : `${monthLabel(period)} · exact count date unavailable`;

const CountQualityModal = ({ isOpen, onClose, loading = false, error = null, data = null }) => {
  if (!isOpen) return null;

  const comparison = data?.comparison;
  const bands = comparison?.ratio_bands || {};
  const distribution = comparison?.ratio_distribution || [];
  const maxDistributionCount = Math.max(1, ...distribution.map((band) => Number(band.count) || 0));
  const receipts = data?.implied_receipts || [];
  const negativeMonths = receipts.filter((row) => row.negative_month);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="count-quality-title"
      overlayClassName="count-quality-overlay"
      containerClassName="count-quality-card"
    >
      <header className="count-quality-header">
        <div>
          <h2 id="count-quality-title">Stock count quality</h2>
          <p>
            {data?.previous_period && data?.current_period
              ? `Unilever · ${countDate(data.previous_period, data.previous_count_date)} → ${countDate(data.current_period, data.current_count_date)}`
              : 'Unilever · Jan and Feb 2026 count audit'}
          </p>
        </div>
        <button type="button" className="count-quality-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </header>

      <div className="count-quality-content">
        {loading && <p role="status">Loading count-quality details…</p>}
        {!loading && error && <p className="count-quality-error" role="alert">Could not load count-quality details: {error}</p>}
        {!loading && !error && !data?.available && (
          <p className="count-quality-error" role="status">{data?.reason || 'Count-quality data is unavailable.'}</p>
        )}
        {!loading && !error && data?.available && (
          <>
            <section className="count-quality-verdict" aria-label="Count-quality verdict">
              <strong>{data.verdict?.text || 'unresolved'}</strong>
              {data.verdict?.reason && <span>{data.verdict.reason}</span>}
            </section>

            <section className="count-quality-section">
              <h3>Count comparison</h3>
              <p>
                {number(comparison.compared_products)} comparable products out of {number(comparison.matched_products)} present in both
                counts; {number(comparison.unmatched_products)} did not have a pair.
              </p>
              <div className="count-quality-metrics">
                <div><span>Median Feb ÷ Jan</span><strong>{comparison.median_ratio == null ? '—' : `x${Number(comparison.median_ratio).toFixed(2)}`}</strong></div>
                <div><span>1.8x–2.2x</span><strong>{number(bands['1_8_to_2_2'])}</strong></div>
                <div><span>Below 1.2x</span><strong>{number(bands.below_1_2)}</strong></div>
                <div><span>Above 3x</span><strong>{number(bands.above_3)}</strong></div>
              </div>
              {distribution.length > 0 && (
                <div className="count-quality-distribution" aria-label="Feb to Jan count ratio distribution">
                  <h4>Feb ÷ Jan ratio distribution</h4>
                  {distribution.map((band) => (
                    <div className="count-quality-distribution-row" key={band.key}>
                      <span>{band.label}</span>
                      <span className="count-quality-distribution-track" aria-hidden="true">
                        <i style={{ width: `${(Number(band.count || 0) / maxDistributionCount) * 100}%` }} />
                      </span>
                      <strong>{number(band.count)}</strong>
                    </div>
                  ))}
                </div>
              )}
              <p className="count-quality-muted">
                Products counted: {monthLabel(data.previous_period)} {number(data.counts?.previous_products)} · {monthLabel(data.current_period)} {number(data.counts?.current_products)}.
                Missing Jan: {number(comparison.missing_previous_count)} · missing Feb: {number(comparison.missing_current_count)}.
                {comparison.excluded_nonpositive_or_missing_pieces > 0
                  ? ` Excluded from the ratio because pieces were missing or not positive: ${number(comparison.excluded_nonpositive_or_missing_pieces)}.`
                  : ''}
              </p>
            </section>

            <section className="count-quality-section count-quality-checks">
              <h3>Count checks</h3>
              <div>
                <strong>Duplicate product codes</strong>
                {data.duplicate_codes?.length
                  ? <ul>{data.duplicate_codes.map((row) => <li key={row.sku_code}>{row.sku_code} · {row.rows} rows</li>)}</ul>
                  : <p>None found in the February count.</p>}
              </div>
              <div>
                <strong>Multiple locations</strong>
                {data.location?.status === 'verified'
                  ? <p>{number(data.location.products_multiple_locations?.length)} products appear in more than one recorded region.</p>
                  : <p>Could not verify physical locations: {data.location?.reason} {number(data.location?.rows_without_region)} of {number(data.location?.rows)} February count rows have no {data.location?.field || 'region'} recorded.</p>}
                {!!data.location?.products_multiple_regions?.length && (
                  <p>Products with multiple recorded regions: {data.location.products_multiple_regions.join(', ')}</p>
                )}
              </div>
              <div>
                <strong>Different units</strong>
                <p>{data.unit?.reason || 'Could not verify: a unit is not recorded on each count row.'}</p>
              </div>
            </section>

            <section className="count-quality-section">
              <h3>Estimated receipts by month</h3>
              <p>{data.implied_receipts_note}</p>
              {receipts.length > 0 ? (
                <>
                  <div className="count-quality-table-wrap" tabIndex={0}>
                    <table className="count-quality-table">
                      <thead>
                        <tr><th scope="col">Month</th><th scope="col">Net implied receipts (pcs)</th><th scope="col">Products with negative balance</th></tr>
                      </thead>
                      <tbody>
                        {receipts.map((row) => (
                          <tr key={row.period} className={row.negative_month ? 'is-negative' : ''}>
                            <th scope="row">{monthLabel(row.period)}{row.negative_month ? ' · negative month' : ''}</th>
                            <td>{number(row.net_pieces)}</td>
                            <td>{number(row.negative_products)} of {number(row.products)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="count-quality-muted">
                    {negativeMonths.length
                      ? `${negativeMonths.length} month${negativeMonths.length === 1 ? '' : 's'} have a negative net implied receipt.`
                      : 'No month has a negative net implied receipt; product-level negative balances are shown above.'}
                  </p>
                </>
              ) : <p className="count-quality-muted">No implied-receipt rows are available.</p>}
            </section>
          </>
        )}
      </div>
    </Modal>
  );
};

export default CountQualityModal;
