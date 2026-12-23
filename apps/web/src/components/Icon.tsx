import {
  Activity, BarChart3, BookA, BookOpen, Bot, Building, Building2, Calculator, ClipboardCheck, ClipboardList, Columns2, Cpu, Database, Download, FileText, Files, Flame, FlaskConical,
  GitCommitHorizontal, GitCompareArrows, GraduationCap, Grid3x3, HandCoins, HardHat, HeartHandshake, HeartPulse, History, Landmark, Layers, LayoutDashboard, Library, LifeBuoy, ListChecks, Lock, Map,
  MessagesSquare, Microscope, Network, Package, PackageCheck, Phone, Radio, RefreshCw, Route, Ruler, Scale, Settings, Share2, ShieldCheck, TrendingUp, Truck, UserRound, Users, Wallet, Warehouse, Waypoints,
  Circle, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  Activity, BarChart3, BookA, BookOpen, Bot, Building, Building2, Calculator, ClipboardCheck, ClipboardList, Columns: Columns2, Cpu, Database, Download, FileText, Files, Flame, FlaskConical,
  GitCommit: GitCommitHorizontal, GitCompare: GitCompareArrows, GraduationCap, Grid: Grid3x3, HandCoins, HardHat, HeartHandshake, HeartPulse, History, Landmark, Layers, LayoutDashboard, Library, LifeBuoy, ListChecks, Lock, Map,
  MessagesSquare, Microscope, Network, Package, PackageCheck, Phone, Radio, RefreshCw, Route, Ruler, Scale, Settings, Share2, ShieldCheck, TrendingUp, Truck, UserRound, Users, Wallet, Warehouse, Waypoints,
};
export const hasIcon = (name: string) => name in ICONS;

export function Icon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  const C = ICONS[name] ?? Circle;
  return <C size={size} className={className} aria-hidden />;
}
