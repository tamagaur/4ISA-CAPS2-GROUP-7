// The Reference Guide's pictures (2026-11-30, ReferenceGuide-v2 and the adviser's T144: show how a figure is worked
// out, not only say it). Each draws a rule, never a figure: the pages hold the real numbers, so nothing here is a
// sample presented as data. The cut-offs drawn are the ones the entries' own text states (SSM's 3-week rule; the
// ABC classes at 80% and 95% of sales; the model bins at 3, 12 and 24 months).
import React from 'react';
import { StatusScale } from './PagePieces';
import { MonthsTrack } from './ui/ModelTrack';
import './ui/viz.css';

// Weeks of cover against SSM's rule: under the line, less stock than the rule asks; over it, more.
const WeeksPicture = () => (
  <div className="rv-weeks" role="img" aria-label="A scale of weeks of cover with SSM's 3-week rule marked in the middle">
    <div className="rv-weeks-bar">
      <span className="rv-zone is-under">Less than the rule</span>
      <span className="rv-zone is-over">More than the rule</span>
      <span className="rv-rule" style={{ left: '50%' }}><b>SSM&apos;s rule · 3 weeks</b></span>
    </div>
    <div className="rv-ticks"><span style={{ left: 0 }}>0 weeks</span><span style={{ left: '100%' }}>6 weeks</span></div>
  </div>
);

// The plan's need, built in layers: this month's forecast, then safety stock, then the rest of the target; the order
// fills what stock on hand does not cover.
const LayersPicture = ({ withOrder = false }) => (
  <div className="rv-layers-wrap">
    <span className="rv-caption">The plan&apos;s need for one product, filled in this order</span>
    <div className="viz-layers" role="img" aria-label="This month's forecast first, then safety stock, then the rest of the target stock">
      <span className="viz-layer is-demand" style={{ flex: '40 1 0' }}>1 · This month&apos;s forecast</span>
      <span className="viz-layer is-ss" style={{ flex: '28 1 0' }}>2 · Safety stock</span>
      <span className="viz-layer is-rest" style={{ flex: '32 1 0' }}>3 · Rest of the target</span>
    </div>
    {withOrder && (
      <div className="viz-layers" role="img" aria-label="Stock on hand covers part of the need; the suggested order covers the rest">
        <span className="viz-layer is-onhand" style={{ flex: '45 1 0' }}>Stock on hand</span>
        <span className="viz-layer is-order" style={{ flex: '55 1 0' }}>Suggested order</span>
      </div>
    )}
    <span className="rv-caption">
      {withOrder
        ? 'The order fills what stock on hand does not cover. When the supplier allocation is short, layer 3 is cut first and layer 1 last.'
        : 'Target stock is layers 2 and 3: the safety stock and the sales expected before the next delivery.'}
    </span>
  </div>
);

// A forecast miss, month by month: above the line, the forecast was too high; below it, too low. Shapes only.
const MISS_SHAPE = [38, -22, 14, -40, 26, -12, 8, -30];
const MissPicture = () => (
  <div className="rv-miss-wrap">
    <div className="rv-miss" role="img" aria-label="Bars above and below a line, one per tested month">
      {MISS_SHAPE.map((h, i) => (
        <span key={i} className="rv-miss-col">
          <span className={`rv-miss-bar ${h > 0 ? 'is-above' : 'is-below'}`} style={{ height: `${Math.abs(h)}%`, [h > 0 ? 'bottom' : 'top']: '50%' }} />
        </span>
      ))}
    </div>
    <span className="rv-caption">A picture, not data: each bar is one tested month. Above the line, the forecast was too high; below it, too low. The error adds up the bars&apos; lengths, ignoring the side.</span>
  </div>
);

// The ABC classes: add each product's share of sales from the top; the first 80% are Class A, the next 15% Class B.
const AbcPicture = () => (
  <div className="rv-abc-wrap">
    <span className="rv-caption">Share of sales in pesos, added up from the best-selling product down</span>
    <div className="rv-abc" role="img" aria-label="Class A up to 80% of sales, Class B from 80% to 95%, Class C after 95%">
      <span className="rv-abc-seg is-a" style={{ flex: '80 1 0' }}>A · the first 80%</span>
      <span className="rv-abc-seg is-b" style={{ flex: '15 1 0' }}>B</span>
      <span className="rv-abc-seg is-c" style={{ flex: '5 1 0' }}>C</span>
    </div>
    <div className="rv-ticks"><span style={{ left: 0 }}>0%</span><span style={{ left: '80%' }}>80%</span><span style={{ left: '95%' }}>95%</span><span style={{ left: '100%' }}>100%</span></div>
  </div>
);

const STATUS = () => <StatusScale overLabel="At or above target" />;
const PICTURES = {
  'CRITICAL, URGENT, PLANNED and NO DATA': STATUS,
  'Stock labels: Could run out, Running low, Stocked enough': STATUS,
  'Could run out (Below safety stock card)': STATUS,
  'More than needed (proposed)': () => <LayersPicture />,
  Forecast: () => <MonthsTrack />,
  'Safety stock': () => <LayersPicture />,
  'Target stock': () => <LayersPicture />,
  'Suggested order': () => <LayersPicture withOrder />,
  'Weeks of cover (pieces)': WeeksPicture,
  'Weeks of stock (Stock cover card)': WeeksPicture,
  'Weeks of stock (month by month)': WeeksPicture,
  'SSM’s 3-week rule': WeeksPicture,
  'Test error (WAPE)': MissPicture,
  'Usually off by about X%': MissPicture,
  'ABC classification': AbcPicture,
  'Top, middle and low sellers (Class A / B / C)': AbcPicture,
  'Revenue share and cumulative share': AbcPicture,
};

const ReferencePicture = ({ term }) => {
  const Picture = PICTURES[term];
  if (!Picture) return null;
  return (
    <div className="dict-visual">
      <span className="dict-word-box-label">In a picture</span>
      <Picture />
    </div>
  );
};

export default ReferencePicture;
