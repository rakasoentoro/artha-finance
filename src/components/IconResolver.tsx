import {
  AirplaneTilt,
  Bank,
  Basket,
  BookOpen,
  Briefcase,
  Buildings,
  Car,
  ChartLineUp,
  Coins,
  CreditCard,
  Desktop,
  DeviceMobile,
  DotsThreeCircle,
  FilmStrip,
  ForkKnife,
  Gift,
  Heartbeat,
  House,
  Laptop,
  Lightning,
  Money,
  PiggyBank,
  PlusCircle,
  ShieldCheck,
  ShoppingBag,
  Sparkle,
  Target,
  TrendUp,
  Wallet,
} from '@phosphor-icons/react';
import type { IconProps } from '@phosphor-icons/react';
import type { AccountType } from '../types/finance';

const ICON_MAP: Record<string, React.ComponentType<IconProps>> = {
  Briefcase,
  Laptop,
  TrendUp,
  Gift,
  PlusCircle,
  ForkKnife,
  ShoppingBasket: Basket,
  House,
  Lightning,
  Car,
  Heartbeat,
  FilmStrip,
  ShoppingBag,
  BookOpen,
  PiggyBank,
  DotsThreeCircle,
  ShieldCheck,
  AirplaneTilt,
  Desktop,
  Buildings,
  Target,
  Sparkle,
  Coins,
  Wallet,
};

export function CategoryIcon({
  name,
  size = 18,
  color,
}: {
  name: string;
  size?: number;
  color?: string;
}) {
  const Component = ICON_MAP[name] ?? DotsThreeCircle;
  return <Component size={size} weight="duotone" color={color} aria-hidden="true" />;
}

export function AccountTypeIcon({ type, size = 20 }: { type: AccountType; size?: number }) {
  switch (type) {
    case 'bank':
      return <Bank size={size} weight="duotone" aria-hidden="true" />;
    case 'ewallet':
      return <DeviceMobile size={size} weight="duotone" aria-hidden="true" />;
    case 'investment':
      return <ChartLineUp size={size} weight="duotone" aria-hidden="true" />;
    case 'credit':
      return <CreditCard size={size} weight="duotone" aria-hidden="true" />;
    case 'cash':
    default:
      return <Money size={size} weight="duotone" aria-hidden="true" />;
  }
}

// oxlint-disable-next-line react/only-export-components
export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  bank: 'Rekening Bank',
  ewallet: 'E-Wallet',
  investment: 'Investasi & Tabungan',
  cash: 'Tunai',
  credit: 'Kartu Kredit',
};
