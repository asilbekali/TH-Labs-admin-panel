/**
 * The panel's icons, now lucide — the same set as the Business panel. Each
 * renders with lucide's own class names (lucide-users, lucide-arrow-right…),
 * which is what the hover micro-interactions in business.css key on, so any
 * button or link holding one of these animates without opting in.
 */
import {
  Activity,
  ArrowLeft,
  BadgePercent,
  Bug,
  Building2,
  Check,
  ChevronRight,
  CircleAlert,
  Coins,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  Gamepad2,
  Gift,
  Globe,
  HeartPulse,
  Inbox,
  Info,
  KeyRound,
  LayoutDashboard,
  List,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Ticket,
  Sparkles,
  Star,
  Sun,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'

type Props = { className?: string }


export const IconDashboard = (p: Props) => <LayoutDashboard strokeWidth={1.75} aria-hidden {...p} />
export const IconUsers = (p: Props) => <Users strokeWidth={1.75} aria-hidden {...p} />
export const IconShield = (p: Props) => <ShieldCheck strokeWidth={1.75} aria-hidden {...p} />
export const IconList = (p: Props) => <List strokeWidth={1.75} aria-hidden {...p} />
export const IconCard = (p: Props) => <CreditCard strokeWidth={1.75} aria-hidden {...p} />
export const IconActivity = (p: Props) => <Activity strokeWidth={1.75} aria-hidden {...p} />
export const IconSearch = (p: Props) => <Search strokeWidth={1.75} aria-hidden {...p} />
export const IconPlus = (p: Props) => <Plus strokeWidth={1.75} aria-hidden {...p} />
export const IconEdit = (p: Props) => <Pencil strokeWidth={1.75} aria-hidden {...p} />
export const IconTrash = (p: Props) => <Trash2 strokeWidth={1.75} aria-hidden {...p} />
export const IconEye = (p: Props) => <Eye strokeWidth={1.75} aria-hidden {...p} />
export const IconRefresh = (p: Props) => <RefreshCw strokeWidth={1.75} aria-hidden {...p} />
export const IconLogout = (p: Props) => <LogOut strokeWidth={1.75} aria-hidden {...p} />
export const IconAlert = (p: Props) => <CircleAlert strokeWidth={1.75} aria-hidden {...p} />
export const IconInfo = (p: Props) => <Info strokeWidth={1.75} aria-hidden {...p} />
export const IconCheck = (p: Props) => <Check strokeWidth={1.75} aria-hidden {...p} />
export const IconBack = (p: Props) => <ArrowLeft strokeWidth={1.75} aria-hidden {...p} />
export const IconMenu = (p: Props) => <Menu strokeWidth={1.75} aria-hidden {...p} />
export const IconSun = (p: Props) => <Sun strokeWidth={1.75} aria-hidden {...p} />
export const IconMoon = (p: Props) => <Moon strokeWidth={1.75} aria-hidden {...p} />
export const IconInbox = (p: Props) => <Inbox strokeWidth={1.75} aria-hidden {...p} />
export const IconUserPlus = (p: Props) => <UserPlus strokeWidth={1.75} aria-hidden {...p} />
export const IconKey = (p: Props) => <KeyRound strokeWidth={1.75} aria-hidden {...p} />
export const IconCoin = (p: Props) => <Coins strokeWidth={1.75} aria-hidden {...p} />
export const IconGift = (p: Props) => <Gift strokeWidth={1.75} aria-hidden {...p} />
export const IconChevron = (p: Props) => <ChevronRight strokeWidth={1.75} aria-hidden {...p} />
export const IconCopy = (p: Props) => <Copy strokeWidth={1.75} aria-hidden {...p} />
export const IconExternal = (p: Props) => <ExternalLink strokeWidth={1.75} aria-hidden {...p} />
export const IconPulse = (p: Props) => <HeartPulse strokeWidth={1.75} aria-hidden {...p} />
export const IconX = (p: Props) => <X strokeWidth={1.75} aria-hidden {...p} />
export const IconGlobe = (p: Props) => <Globe strokeWidth={1.75} aria-hidden {...p} />
export const IconMessage = (p: Props) => <MessageSquare strokeWidth={1.75} aria-hidden {...p} />
export const IconStar = (p: Props) => <Star strokeWidth={1.75} aria-hidden {...p} />
export const IconBug = (p: Props) => <Bug strokeWidth={1.75} aria-hidden {...p} />
export const IconEyeOff = (p: Props) => <EyeOff strokeWidth={1.75} aria-hidden {...p} />
export const IconLock = (p: Props) => <Lock strokeWidth={1.75} aria-hidden {...p} />
export const IconMail = (p: Props) => <Mail strokeWidth={1.75} aria-hidden {...p} />
export const IconSend = (p: Props) => <Send strokeWidth={1.75} aria-hidden {...p} />
export const IconSparkle = (p: Props) => <Sparkles strokeWidth={1.75} aria-hidden {...p} />
export const IconReply = (p: Props) => <Reply strokeWidth={1.75} aria-hidden {...p} />
export const IconGamepad = (p: Props) => <Gamepad2 strokeWidth={1.75} aria-hidden {...p} />
export const IconBuilding = (p: Props) => <Building2 strokeWidth={1.75} aria-hidden {...p} />
export const IconTicket = (p: Props) => <Ticket strokeWidth={1.75} aria-hidden {...p} />
export const IconBadgePercent = (p: Props) => <BadgePercent strokeWidth={1.75} aria-hidden {...p} />
