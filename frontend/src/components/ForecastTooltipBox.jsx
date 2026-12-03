// The one tooltip of SKU Forecast's charts (2026-12-04): the main card's box, its title, one row per series and its notes.
// rows: [{ name, value (words), color }]. Shared by the past-sales chart and the forecast-minus-actual bars.
const ForecastTooltipBox = ({ title, tag = null, before = null, rows = [], extra = null, children = null }) => (
  <div className="forecast-tooltip">
    <p className="tooltip-label">
      {title}
      {tag && <span className="tooltip-label-tag"> ({tag})</span>}
    </p>
    {before}
    <dl className="tooltip-rows">
      {rows.map((r) => (
        <div key={r.name} className="tooltip-row">
          <dt>
            <span className="tooltip-dot" style={{ backgroundColor: r.color }} />
            {r.name}
          </dt>
          <dd>{r.value}</dd>
        </div>
      ))}
      {extra}
    </dl>
    {children}
  </div>
);

export default ForecastTooltipBox;
