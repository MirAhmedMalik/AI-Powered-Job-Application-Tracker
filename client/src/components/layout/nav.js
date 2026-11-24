import { LayoutDashboard, Briefcase, CalendarDays, BarChart3, Sparkles, Settings } from "lucide-react";

// one list for the sidebar, the mobile bar and the command menu
export const NAV_GROUPS = [
  {
    label: "Track",
    items: [
      { to: "/dashboard", label: "Dashboard", short: "Home", icon: LayoutDashboard },
      { to: "/jobs", label: "Jobs", short: "Jobs", icon: Briefcase },
      { to: "/calendar", label: "Calendar", short: "Calendar", icon: CalendarDays },
      { to: "/analytics", label: "Analytics", short: "Stats", icon: BarChart3 },
    ],
  },
  {
    label: "Prepare",
    items: [{ to: "/ai", label: "AI tools", short: "AI", icon: Sparkles }],
  },
];

export const MOBILE_NAV = NAV_GROUPS.flatMap((g) => g.items);
export const ALL_PAGES = [...MOBILE_NAV, { to: "/settings", label: "Settings", icon: Settings }];
