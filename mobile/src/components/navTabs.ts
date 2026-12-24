import { ChartPie, House, ReceiptText, Settings, type LucideIcon } from 'lucide-react-native';
import type { ViewTab } from '../types';

export const NAV_TABS: { id: ViewTab; label: string; Icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Home', Icon: House },
  { id: 'bills', label: 'Bills', Icon: ReceiptText },
  { id: 'reports', label: 'Reports', Icon: ChartPie },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

/** Looking ahead is the second half of Reports. */
export const tabFor = (view: ViewTab): ViewTab => (view === 'projections' ? 'reports' : view);
