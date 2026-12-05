// Shown for a URL that is no page of the app: a typo or an old bookmark (2026-12-05, audit R5). It used to be a
// silent redirect to the Dashboard, so a mistyped link looked like it had worked. Same frame as NoAccess.
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { usePermissions } from '../permissions/context';
import { PAGES } from '../permissions/keys';
import './NoAccess.css';

const NotFound = () => {
  const { pathname } = useLocation();
  const { hasPermission } = usePermissions();
  const firstPage = PAGES.find((page) => hasPermission(page.permission));

  return (
    <div className="no-access-page">
      <div className="no-access-card" role="alert">
        <SearchX size={28} className="no-access-icon" aria-hidden="true" />
        <h2 className="no-access-title">Page not found</h2>
        <p className="no-access-text">There is no page at <code>{pathname}</code>. Check the address, or pick a page from the menu.</p>
        {firstPage && <Link to={firstPage.path} className="no-access-link">Go to {firstPage.label}</Link>}
      </div>
    </div>
  );
};

export default NotFound;
