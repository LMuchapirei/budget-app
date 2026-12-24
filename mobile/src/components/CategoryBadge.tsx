import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Banknote,
  Briefcase,
  Bus,
  Car,
  Coins,
  Droplets,
  Film,
  Fuel,
  Gift,
  Heart,
  House,
  Lightbulb,
  Pill,
  Receipt,
  Repeat,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Tag,
  TrendingUp,
  Utensils,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import { colorFor } from '../theme';
import type { CustomCategory } from '../types';
import { getCategoryIcon } from './forms/AddCategorySheet';

const BY_CATEGORY: Record<string, LucideIcon> = {
  Housing: House,
  Food: Utensils,
  Transport: Car,
  Utilities: Lightbulb,
  Entertainment: Film,
  Health: Heart,
  Shopping: ShoppingBag,
  Subscriptions: Repeat,
  Other: Receipt,
  Salary: Banknote,
  Freelance: Briefcase,
  Investments: TrendingUp,
  Gifts: Gift,
  'Other Income': Coins,
};

/** Common things that deserve a clearer picture than their category's. */
const BY_NAME: [RegExp, LucideIcon][] = [
  [/\b(electricity|power|zesa|eskom)\b/i, Zap],
  [/\bwater\b/i, Droplets],
  [/\b(fuel|petrol|diesel)\b/i, Fuel],
  [/\b(taxi|bus|kombi)\b/i, Bus],
  [/\b(airtime|data|phone)\b/i, Smartphone],
  [/\b(internet|wifi|fibre)\b/i, Wifi],
  [/\b(grocer(y|ies)|supermarket)\b/i, ShoppingBasket],
  [/\b(medicine|pharmacy)\b/i, Pill],
];

export function iconFor(category: string, custom: CustomCategory[], name = ''): LucideIcon {
  const own = getCategoryIcon(custom.find((c) => c.title === category)?.icon);
  if (own) return own;
  // Only for built-in categories: a made-up one may mean something else.
  const isBuiltIn = category in BY_CATEGORY;
  return (isBuiltIn && BY_NAME.find(([pattern]) => pattern.test(name))?.[1]) || BY_CATEGORY[category] || Tag;
}

export function CategoryBadge({
  category,
  customCategories,
  name,
  size = 40,
}: {
  category: string;
  customCategories: CustomCategory[];
  name?: string;
  size?: number;
}) {
  const color = colorFor(category, customCategories);
  const Icon = iconFor(category, customCategories, name);
  return (
    <View
      style={[styles.badge, { width: size, height: size, borderRadius: size * 0.32, backgroundColor: `${color}22` }]}
    >
      <Icon size={size * 0.48} color={color} strokeWidth={1.9} />
    </View>
  );
}

const styles = StyleSheet.create({ badge: { alignItems: 'center', justifyContent: 'center' } });
