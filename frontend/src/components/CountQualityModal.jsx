import React from 'react';
import { X } from 'lucide-react';
import Modal from './Modal';
import './CountQualityModal.css';

// The Stock on hand card's count check (GET /dashboard/count-quality, 2026-12-04): the range's headline count against
// the count before it. It shows the team's reviewed note on either count (backend/data_notes), what was measured, and
// what the source cannot show. No verdict of its own: the earlier ratio limits had no recorded source.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const number = (value) => (value == null ? '—' : Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 }));
const monthLabel = (period) => (period ? `${MONTHS[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}` : null);
const countDate = (period, date) => (date ? `${monthLabel(period)} count, taken ${date}` : `${monthLabel(period)} count`);
const plural = (n, word) => `${number(n)} ${word}${Number(n) === 1 ? '' : 's'}`;

const CountQualityModal = ({ isOpen, onClose, loading = false, error = null, data = null }) => {
  if (!isOpen) return null;

  const cur = monthLabel(data?.current_period);
  const prev = monthLabel(data?.previous_period);
  const c = data?.comparison;
  const review = data?.review || [];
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
          <h2 id="count-quality-title">Stock count check</h2>
          {data?.available && (
            <p>
              Unilever · {prev ? `${countDate(data.previous_period, data.previous_count_date)} → ` : ''}
              {countDate(data.current_period, data.current_count_date)}
            </p>
          )}
        </div>
        <button type="button" className="count-quality-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </header>

      <div className="count-quality-content">
        {loading && <p role="status">Loading the count check…</p>}
        {!loading && error && <p className="count-quality-error" role="alert">Could not load the count check: {error}</p>}
        {!loading && !error && !data?.available && (
          <p className="count-quality-error" role="status">{data?.reason || 'The count check is unavailable.'}</p>
        )}
        {!loading && !error && data?.available && (
          <>
            {/* The one judgement on record: the team's reviewed list (backend/data_notes). */}
            <section className="count-quality-verdict" aria-label="Team review of these counts">
              <strong>Team review</strong>
              {review.length > 0
                ? review.map((row) => (
                  <span key={`${row.period}-${row.kind}`}>
                    {monthLabel(row.period)} count{row.kind === 'flagged' ? ' flagged' : ''}: {row.note}
                  </span>
                ))
                : <span>The team&apos;s review has not flagged {prev ? 'either count' : 'this count'}.</span>}
            </section>

            <section className="count-quality-section">
              <h3>{prev ? `${cur} against ${prev}` : cur}</h3>
              {c ? (
                <>
                  <p>
                    {plural(c.compared_products, 'product')} are in both counts with pieces above zero. In {cur},{' '}
                    {number(c.rose)} counted more pieces than in {prev}, {number(c.fell)} fewer and {number(c.same)} the same.
                  </p>
                  <div className="count-quality-metrics">
                    <div>
                      <span>Typical product (median), {cur} ÷ {prev}</span>
                      <strong>{c.median_ratio == null ? '—' : `×${Number(c.median_ratio).toFixed(2)}`}</strong>
                    </div>
                    <div><span>Counted more</span><strong>{number(c.rose)}</strong></div>
                    <div><span>Counted fewer</span><strong>{number(c.fell)}</strong></div>
                    <div><span>Same</span><strong>{number(c.same)}</strong></div>
                  </div>
                  <p className="count-quality-muted">
                    Products counted: {prev} {number(data.counts?.previous_products)} · {cur} {number(data.counts?.current_products)}.
                    {' '}In {cur} only: {number(c.missing_previous_count)} · in {prev} only: {number(c.missing_current_count)}.
                    {c.excluded_nonpositive_or_missing_pieces > 0
                      ? ` Left out of the comparison because pieces were missing or zero: ${number(c.excluded_nonpositive_or_missing_pieces)}.`
                      : ''}
                  </p>
                </>
              ) : (
                <p>No earlier count is loaded, so there is nothing to compare {cur} with.</p>
              )}
            </section>

            <section className="count-quality-section count-quality-checks">
              <h3>Checks on the {cur} count rows</h3>
              <div>
                <strong>Product codes counted twice</strong>
                {data.duplicate_codes?.length
                  ? <ul>{data.duplicate_codes.map((row) => <li key={row.sku_code}>{row.sku_code} · {row.rows} rows</li>)}</ul>
                  : <p>None.</p>}
              </div>
              <div>
                <strong>Regions</strong>
                <p>
                  {number(data.regions?.rows_without_region)} of {number(data.regions?.rows)} count rows have no region.
                  {data.regions?.products_in_more_than_one?.length
                    ? ` Recorded in more than one region: ${data.regions.products_in_more_than_one.join(', ')}.`
                    : ' No product is recorded in more than one region.'}
                </p>
              </div>
            </section>

            <section className="count-quality-section">
              <h3>What this check cannot show</h3>
              <ul>{(data.limits || []).map((limit) => <li key={limit.key}>{limit.text}</li>)}</ul>
            </section>

            <section className="count-quality-section">
              <h3>Estimated receipts by month</h3>
              <p>{data.implied_receipts_note}</p>
              {receipts.length > 0 ? (
                <>
                  <div className="count-quality-table-wrap" tabIndex={0}>
                    <table className="count-quality-table">
                      <thead>
                        <tr><th scope="col">Month</th><th scope="col">Net estimated receipts (pcs)</th><th scope="col">Products with a negative balance</th></tr>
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
                      ? `${plural(negativeMonths.length, 'month')} in this range have a negative net estimated receipt.`
                      : 'No month in this range has a negative net estimated receipt.'}
                  </p>
                </>
              ) : <p className="count-quality-muted">No estimated receipts in this range.</p>}
            </section>
          </>
        )}
      </div>
    </Modal>
  );
};

export default CountQualityModal;
