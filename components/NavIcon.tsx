import { ArrowRight, CalendarCheck, Flag, Map, UserRound } from "lucide-react";

const icons = {
  map: Map,
  report: Flag,
  cleanups: CalendarCheck,
  profile: UserRound,
  arrow: ArrowRight,
};

export type NavIconName = keyof typeof icons;

export function NavIcon({ name }: { name: NavIconName }) {
  const Icon = icons[name];
  return <Icon size={20} strokeWidth={1.8} aria-hidden="true" />;
}
