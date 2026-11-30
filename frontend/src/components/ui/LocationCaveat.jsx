import React from 'react';
import { MapPin } from 'lucide-react';

// Where the stock and the sales come from, on any card or section that sets one
// against the other (2026-11-30). The text is the API's (GET /dashboard
// `location_caveat`, from backend/data_notes.COVER_CAVEATS); nothing is written
// here, and with no text the line is not drawn.
const LocationCaveat = ({ text, className = '' }) => {
  if (!text) return null;
  return (
    <p className={`location-caveat ${className}`.trim()}>
      <MapPin size={13} aria-hidden="true" />
      <span>Stock and sales come from different places: {text}.</span>
    </p>
  );
};

export default LocationCaveat;
