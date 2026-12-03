import {
  BookOpen,
  ChartLine,
  ClipboardList,
  Database,
  Layers,
  LayoutDashboard,
  Package,
  RotateCcw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { permissionForPath } from './permissions/keys.js';

export const navSections = [
  {
    label: null,
    items: [
      { name: 'Dashboard', icon: LayoutDashboard, path: '/' },
    ],
  },
  {
    // Analytics before Operations: the page tells its story as the Dashboard
    // does (what's happening -> what matters -> what's next -> what to do), so
    // the reader meets the analysis before the order it leads to (2026-12-03).
    label: 'Analytics & Forecasting',
    items: [
      { name: 'Category Trends', icon: ChartLine, path: '/category-trends' },
      { name: 'SKU Forecast', icon: TrendingUp, path: '/forecast' },
    ],
  },
  {
    label: 'Inventory Operations',
    items: [
      { name: 'ABC Classification', icon: Layers, path: '/abc' },
      { name: 'Reorder Recommendations', icon: RotateCcw, path: '/reorder' },
      { name: 'SKU Management', icon: Package, path: '/sku-management' },
    ],
  },
  {
    label: 'Data & Governance',
    items: [
      { name: 'Reference Guide', icon: BookOpen, path: '/data-dictionary' },
      { name: 'Audit Log', icon: ClipboardList, path: '/audit-log' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { name: 'Data Management', icon: Database, path: '/upload' },
      { name: 'User Management', icon: Users, path: '/users' },
    ],
  },
];

export function nextNavItem(path, canOpen) {
  const items = navSections.flatMap((section) => section.items);
  const currentIndex = items.findIndex((item) => item.path === path);
  if (currentIndex < 0) return null;
  return items.slice(currentIndex + 1)
    .find((item) => canOpen(permissionForPath(item.path))) || null;
}
