import {
  Bell,
  PieChart,
  Settings,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import type { ViewTab } from '../types';

export const NAV_TABS: { id: ViewTab; label: string; Icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Ledger', Icon: Wallet },
  { id: 'bills', label: 'Bills', Icon: Bell },
  { id: 'projections', label: 'Projections', Icon: TrendingUp },
  { id: 'reports', label: 'Reports', Icon: PieChart },
  { id: 'settings', label: 'Settings', Icon: Settings },
];
