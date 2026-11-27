import {
  ArrowLeftRight,
  Banknote,
  Bell,
  HandCoins,
  Inbox,
  LayoutDashboard,
  Receipt,
  Settings,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/types";

export type NavItem = { href: string; label: string; icon: LucideIcon };

const shared: NavItem[] = [
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/profile", label: "Profile & security", icon: UserRound },
];

export const NAV: Record<Role, { title: string; items: NavItem[] }[]> = {
  CUSTOMER: [
    {
      title: "Banking",
      items: [
        { href: "/customer", label: "Dashboard", icon: LayoutDashboard },
        { href: "/customer/accounts", label: "Accounts", icon: Wallet },
        { href: "/customer/transfer", label: "Transfer money", icon: ArrowLeftRight },
        { href: "/customer/requests", label: "Deposits & withdrawals", icon: Banknote },
        { href: "/customer/transactions", label: "Transactions", icon: Receipt },
        { href: "/customer/loans", label: "Loans", icon: HandCoins },
      ],
    },
    { title: "Account", items: shared },
  ],
  STAFF: [
    {
      title: "Operations",
      items: [
        { href: "/staff", label: "Overview", icon: LayoutDashboard },
        { href: "/staff/customers", label: "Customers", icon: Users },
        { href: "/staff/requests", label: "Cash requests", icon: Inbox },
        { href: "/staff/transactions", label: "Transactions", icon: Receipt },
        { href: "/staff/loans", label: "Loan applications", icon: HandCoins },
      ],
    },
    { title: "Account", items: shared },
  ],
  ADMIN: [
    {
      title: "Management",
      items: [
        { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
        { href: "/admin/customers", label: "Customers", icon: Users },
        { href: "/admin/accounts", label: "Bank accounts", icon: Wallet },
        { href: "/admin/transactions", label: "Transactions", icon: Receipt },
        { href: "/admin/requests", label: "Cash requests", icon: Inbox },
        { href: "/admin/loans", label: "Loans", icon: HandCoins },
        { href: "/admin/settings", label: "Limits & fees", icon: Settings },
      ],
    },
    { title: "Account", items: shared },
  ],
};
