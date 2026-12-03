import {
  BarChart3,
  Settings,
  Users,
  Bookmark,
  Clock,
  BookOpen,
  Building2,
  CalendarRange,
  CheckSquare,
  ClipboardList,
  FileStack,
  Flag,
  FolderUp,
  GraduationCap,
  Layers,
  LayoutDashboard,
  ListTree,
  Search,
  Sparkles,
  Upload,
  User,
  type LucideIcon,
} from 'lucide-react'
import type { Role } from '../context/auth'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Match only the exact path (for index-like routes). */
  end?: boolean
}

export interface NavSection {
  title: string
  items: NavItem[]
}

export const publicNav: NavItem[] = [
  { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/departments', label: 'Departments', icon: Building2 },
  { to: '/browse', label: 'Browse', icon: Search },
  { to: '/about', label: 'About', icon: BookOpen },
  { to: '/contact', label: 'Contact', icon: User },
]

/* Only pages that work are linked. */
const studentSection: NavSection = {
  title: 'Study',
  items: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/browse', label: 'Browse resources', icon: Search },
    { to: '/practice', label: 'AI practice', icon: Sparkles },
    { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
    { to: '/recent', label: 'Recently viewed', icon: Clock },
    { to: '/my-reports', label: 'My reports', icon: Flag },
    { to: '/profile', label: 'Profile', icon: User },
  ],
}

const contributorSection: NavSection = {
  title: 'Contribute',
  items: [
    { to: '/contributor', label: 'Contributor home', icon: FolderUp, end: true },
    { to: '/contributor/upload', label: 'Upload resource', icon: Upload },
    { to: '/contributor/submissions', label: 'My submissions', icon: ClipboardList },
  ],
}

const adminSections: NavSection[] = [
  {
    title: 'Administration',
    items: [
      { to: '/admin', label: 'Overview', icon: BarChart3, end: true },
      { to: '/admin/approvals', label: 'Pending approvals', icon: CheckSquare },
      { to: '/admin/resources', label: 'Resources', icon: FileStack },
      { to: '/admin/reports', label: 'Reports', icon: Flag },
      { to: '/admin/users', label: 'Users', icon: Users },
    ],
  },
  {
    title: 'Academic catalog',
    items: [
      { to: '/admin/departments', label: 'Departments', icon: Building2 },
      { to: '/admin/regulations', label: 'Regulations', icon: GraduationCap },
      { to: '/admin/semesters', label: 'Semesters', icon: CalendarRange },
      { to: '/admin/subjects', label: 'Subjects', icon: Layers },
      { to: '/admin/units', label: 'Units & topics', icon: ListTree },
    ],
  },
  {
    title: 'Platform',
    items: [
      { to: '/admin/ai-usage', label: 'AI usage', icon: Sparkles },
      { to: '/admin/settings', label: 'Settings', icon: Settings },
    ],
  },
]

/** Sidebar sections visible to a role. UX only — routes and RLS enforce access. */
export function dashboardNavFor(role: Role | null): NavSection[] {
  if (role === 'admin') return [studentSection, contributorSection, ...adminSections]
  if (role === 'contributor') return [studentSection, contributorSection]
  return [studentSection]
}
