import {
  ShoppingCart, Coffee, Car, Lightning, FirstAid, TShirt, Ticket, DeviceMobile, Gift, DotsThree, Briefcase, Coins,
  Percent, ArrowUUpLeft, House, AirplaneTilt, Hammer, PawPrint, BookOpen, Baby, Barbell, FilmSlate, MusicNotes,
  WifiHigh, GasPump, Bus, Pizza, Wine, Scissors, GameController, GraduationCap, Laptop, Heart, PiggyBank, Bank,
  Wallet, CreditCard, Money, HandCoins, ForkKnife, Pill, Train, Sparkle, Plant, Couch, Wrench, Cigarette, Sneaker,
  type Icon as PhIcon,
} from '@phosphor-icons/react';
import type { AccountType } from './model';

export const CATEGORY_ICONS: Record<string, PhIcon> = {
  cart: ShoppingCart, coffee: Coffee, food: ForkKnife, pizza: Pizza, wine: Wine, car: Car, bus: Bus, train: Train,
  gas: GasPump, bolt: Lightning, house: House, couch: Couch, wrench: Wrench, hammer: Hammer, aid: FirstAid, pill: Pill,
  heart: Heart, gym: Barbell, shirt: TShirt, sneaker: Sneaker, scissors: Scissors, sparkle: Sparkle, ticket: Ticket,
  film: FilmSlate, music: MusicNotes, game: GameController, book: BookOpen, edu: GraduationCap, laptop: Laptop,
  phone: DeviceMobile, wifi: WifiHigh, plane: AirplaneTilt, gift: Gift, baby: Baby, paw: PawPrint, plant: Plant,
  smoke: Cigarette, briefcase: Briefcase, coins: Coins, handcoins: HandCoins, percent: Percent, return: ArrowUUpLeft,
  money: Money, bank: Bank, dots: DotsThree,
};

export const ACCOUNT_ICONS: Record<AccountType, PhIcon> = {
  card: CreditCard,
  cash: Money,
  savings: PiggyBank,
  other: Wallet,
};

export function catIcon(key: string | undefined): PhIcon {
  return (key && CATEGORY_ICONS[key]) || DotsThree;
}
