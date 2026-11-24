import { LayoutDashboard, Briefcase, CalendarDays, BarChart3, Sparkles, Settings, Search, Gauge, FileUser, ClipboardCheck } from "lucide-react";

// one list for the sidebar, the mobile bar and the command menu
const dashboard = { to: "/dashboard", label: "Dashboard", short: "Home", icon: LayoutDashboard };
const jobs = { to: "/jobs", label: "Jobs", short: "Jobs", icon: Briefcase };
const find = { to: "/find", label: "Find jobs", short: "Find", icon: Search };
const matches = { to: "/matches", label: "Matches", short: "Matches", icon: Gauge };

export const NAV_GROUPS = [
  {
    label: "Track",
    items: [
      dashboard,
      jobs,
      { to: "/calendar", label: "Calendar", icon: CalendarDays },
      { to: "/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Find work",
    items: [
      find,
      matches,
      { to: "/applications", label: "Applications", icon: ClipboardCheck },
      { to: "/cv", label: "My CV", icon: FileUser },
    ],
  },
  {
    label: "Prepare",
    items: [{ to: "/ai", label: "AI tools", icon: Sparkles }],
  },
];

const settings = { to: "/settings", label: "Settings", icon: Settings };
export const MOBILE_NAV = [dashboard, jobs, find, matches]; // the fifth place is "More"
const all = NAV_GROUPS.flatMap((g) => g.items);
export const MORE_NAV = [...all.filter((i) => !MOBILE_NAV.includes(i)), settings];
export const ALL_PAGES = [...all, settings];
