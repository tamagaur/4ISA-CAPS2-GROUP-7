// How many Unilever products have no category: GET /sku, counted the way SKU Management's filtered list counts them, so
// the number beside the link is the number of rows it opens. null while loading, without access, or on an error.
import { useEffect, useState } from 'react';
import { getSKUs } from '../api/sku';
import { isUncategorised } from './categoryNames';

export default function useUncategorisedCount(enabled = true) {
  const [count, setCount] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    getSKUs({ principal: 'unilever' })
      .then((res) => { if (!cancelled) setCount((res.items || []).filter((i) => isUncategorised(i.category_path)).length); })
      .catch(() => { if (!cancelled) setCount(null); });
    return () => { cancelled = true; };
  }, [enabled]);
  return enabled ? count : null;
}
