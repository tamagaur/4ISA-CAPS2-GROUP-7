// temporary for defense, revert after
//
// Hides, on the frontend only:
//   - the top bar's "Include sample data" switch (Topbar.jsx), with the data mode held at real (dataMode.js),
//     so a tab that had it on does not stay on with no switch to turn it off;
//   - the Dashboard's "Data notes" card (Dashboard.jsx).
// Nothing is deleted. Undo by reverting the one commit that added this file.
export const HIDE_FOR_DEFENSE = true;
