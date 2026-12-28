import {
  House,
  ChartNoAxesCombined,
  Fuel,
  Truck,
  Building2,
  UsersRound,
  ShieldCheck,
  Settings,
  ClipboardList,
  DatabaseBackup,
  Activity,
  CircleCheck,
  Clock3,
  TriangleAlert,
  TrendingUp,
  HardHat,
  CalendarDays,
  FileSpreadsheet,
  type LucideIcon,
} from "lucide-react";
 
export const MSRIcons = {
  home: House,
  analytics: ChartNoAxesCombined,
  ledger: Fuel,
  machines: Truck,
  sites: Building2,
  users: UsersRound,
  roles: ShieldCheck,
  settings: Settings,
  reports: ClipboardList,
  backups: DatabaseBackup,
  activity: Activity,
  verified: CircleCheck,
  pending: Clock3,
  warning: TriangleAlert,
  growth: TrendingUp,
  operations: HardHat,
  calendar: CalendarDays,
  excel: FileSpreadsheet,
} satisfies Record<string, LucideIcon>;
 
export type MSRIconName = keyof typeof MSRIcons;
 
export function MSRIcon({
  name,
  size = 20,
  className = "",
}: {
  name: MSRIconName;
  size?: number;
  className?: string;
}) {
  const Icon = MSRIcons[name];
 
  return (
    <Icon
      size={size}
      strokeWidth={1.9}
      className={className}
      aria-hidden="true"
    />
  );
}
