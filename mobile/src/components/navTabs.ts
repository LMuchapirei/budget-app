import {
  Bell,
  ChartPie,
  House,
  ReceiptText,
  Settings,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import type { Look } from '../services/storage';
import type { ViewTab } from '../types';

export interface NavTab {
  id: ViewTab;
  label: string;
  Icon: LucideIcon;
}

export const NAV_TABS: Record<Look, NavTab[]> = {
  modern: [
    { id: 'dashboard', label: 'Home', Icon: House },
    { id: 'bills', label: 'Bills', Icon: ReceiptText },
    { id: 'reports', label: 'Reports', Icon: ChartPie },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ],
  classic: [
    { id: 'dashboard', label: 'Home', Icon: Wallet },
    { id: 'bills', label: 'Bills', Icon: Bell },
    { id: 'projections', label: 'Projections', Icon: TrendingUp },
    { id: 'reports', label: 'Reports', Icon: ChartPie },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ],
};

/** In the modern look, projections are the second half of Reports. */
export const tabFor = (view: ViewTab, look: Look): ViewTab =>
  look === 'modern' && view === 'projections' ? 'reports' : view;
