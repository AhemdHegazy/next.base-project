import { useState } from 'react';
import {
  Brain, Lightbulb, Target, Award, Star, Zap, Flame, Heart, Shield,
  BookOpen, Code, Globe, Leaf, Rocket, Crown, Trophy, Medal, CheckCircle,
  Users, UserCheck, Settings, Calculator, Palette, Music, Microscope,
  Compass, TrendingUp, BarChart3, MessageCircle, Phone, Network, Cpu,
  Database, Cloud, Lock, Key, Eye, Search, FileText, Clock, Calendar,
  Smile, ThumbsUp, GraduationCap, Briefcase, DollarSign, Wallet,
  PiggyBank, Activity, Bike, Package, Gift, Tag, Bell, Video, Monitor,
  Smartphone, Wifi, Sun, Moon, Wind, Droplet, Mountain, Wrench, Hammer,
  Pen, Edit3, Handshake, Swords, Gauge, Layers, Map, Grid2x2, LayoutGrid,
  // ── ذهنية ──
  BrainCircuit, Atom, Dna, FlaskConical, Telescope, Binoculars, Radar,
  Puzzle, Workflow, GitBranch, GitMerge, Waypoints, Split, Combine, Scale,
  Gavel, Landmark, ScrollText, ClipboardList, ListChecks, NotebookPen,
  Route, Milestone, Signpost, Blocks, Boxes, Shapes, PenTool, Ruler,
  PencilRuler, DraftingCompass, Recycle, Sprout, TreeDeciduous, ChartPie,
  LineChart, ChartNoAxesCombined, Sigma, Percent, Coins, Banknote,
  TriangleAlert, ShieldAlert, Crosshair, Focus, Sparkles, Gem, Anchor,
  Flag, Bookmark, Library, Archive, FolderTree, SlidersHorizontal, Filter,
  Infinity as InfinityIcon, Hourglass, Building2,
  // ── رقمية ──
  Bot, CircuitBoard, Binary, Terminal, Server, HardDrive, Container, Bug,
  ShieldCheck, KeyRound, Fingerprint, ScanFace, Gamepad2, Joystick, Headset,
  Glasses, MousePointerClick, AppWindow, LayoutDashboard, Cable, Router,
  RadioTower, Satellite, SatelliteDish, QrCode, ScanLine, Barcode,
  ShoppingCart, Store, CreditCard, Receipt, Bitcoin, Webhook, GitPullRequest,
  Component, Cog, MemoryStick, Camera, Film, Clapperboard, Mic, MicVocal,
  Radio, Podcast, Rss, Megaphone, Share2, Link, Hash, AtSign, Mail, Send,
  Inbox, FileCode, FileJson, Table2, Kanban,
  // ── شخصية ──
  User, UserCog, UserPlus, UsersRound, PersonStanding, Footprints, Sunrise,
  Goal, BatteryCharging, Dumbbell, HeartPulse, Laugh, Timer, AlarmClock,
  CalendarCheck, CalendarClock, ListTodo, ClipboardCheck, CheckCheck, Repeat,
  RefreshCw, ArrowUpRight, MapPin, Navigation, Backpack, Speech,
  MessageSquareHeart, HandHeart, HeartHandshake, Feather, Waves,
  // ── اجتماعية ──
  Contact, MessagesSquare, MessageSquare, MessageSquareQuote, Quote, Earth,
  Languages, Hand, PartyPopper, Ticket, Presentation, Building, School,
  Accessibility, Vote,
  type LucideIcon,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/**
 * Icon key → component. Keys are persisted on skills/career paths, so an
 * existing key must never be renamed or removed — only add.
 */
export const ICON_MAP: Record<string, LucideIcon> = {
  brain: Brain, lightbulb: Lightbulb, target: Target, award: Award,
  star: Star, zap: Zap, flame: Flame, heart: Heart, shield: Shield,
  'book-open': BookOpen, code: Code, globe: Globe, leaf: Leaf,
  rocket: Rocket, crown: Crown, trophy: Trophy, medal: Medal,
  'check-circle': CheckCircle, users: Users, 'user-check': UserCheck,
  settings: Settings, calculator: Calculator, palette: Palette,
  music: Music, microscope: Microscope, compass: Compass,
  'trending-up': TrendingUp, 'bar-chart-3': BarChart3,
  'message-circle': MessageCircle, phone: Phone, network: Network,
  cpu: Cpu, database: Database, cloud: Cloud, lock: Lock, key: Key,
  eye: Eye, search: Search, 'file-text': FileText, clock: Clock,
  calendar: Calendar, smile: Smile, 'thumbs-up': ThumbsUp,
  'graduation-cap': GraduationCap, briefcase: Briefcase,
  'dollar-sign': DollarSign, wallet: Wallet, 'piggy-bank': PiggyBank,
  activity: Activity, bike: Bike, package: Package, gift: Gift,
  tag: Tag, bell: Bell, video: Video, monitor: Monitor,
  smartphone: Smartphone, wifi: Wifi, sun: Sun, moon: Moon,
  wind: Wind, droplet: Droplet, mountain: Mountain, wrench: Wrench,
  hammer: Hammer, pen: Pen, 'edit-3': Edit3, handshake: Handshake,
  swords: Swords, gauge: Gauge, layers: Layers, map: Map,
  'grid-2x2': Grid2x2, 'layout-grid': LayoutGrid,

  // ── المهارات الذهنية — بحث، تحليل، استراتيجية، استشراف، تصميم حلول ──
  'brain-circuit': BrainCircuit, atom: Atom, dna: Dna,
  'flask-conical': FlaskConical, telescope: Telescope, binoculars: Binoculars,
  radar: Radar, puzzle: Puzzle, workflow: Workflow, 'git-branch': GitBranch,
  'git-merge': GitMerge, waypoints: Waypoints, split: Split, combine: Combine,
  scale: Scale, gavel: Gavel, landmark: Landmark, 'scroll-text': ScrollText,
  'clipboard-list': ClipboardList, 'list-checks': ListChecks,
  'notebook-pen': NotebookPen, route: Route, milestone: Milestone,
  signpost: Signpost, blocks: Blocks, boxes: Boxes, shapes: Shapes,
  'pen-tool': PenTool, ruler: Ruler, 'pencil-ruler': PencilRuler,
  'drafting-compass': DraftingCompass, recycle: Recycle, sprout: Sprout,
  'tree-deciduous': TreeDeciduous, 'chart-pie': ChartPie,
  'line-chart': LineChart, 'chart-no-axes-combined': ChartNoAxesCombined,
  sigma: Sigma, percent: Percent, coins: Coins, banknote: Banknote,
  'triangle-alert': TriangleAlert, 'shield-alert': ShieldAlert,
  crosshair: Crosshair, focus: Focus, sparkles: Sparkles, gem: Gem,
  anchor: Anchor, flag: Flag, bookmark: Bookmark, library: Library,
  archive: Archive, 'folder-tree': FolderTree,
  'sliders-horizontal': SlidersHorizontal, filter: Filter,
  infinity: InfinityIcon, hourglass: Hourglass, 'building-2': Building2,

  // ── المهارات الرقمية — برمجة، ذكاء اصطناعي، أمن، بيانات، وسائط ──
  bot: Bot, 'circuit-board': CircuitBoard, binary: Binary,
  terminal: Terminal, server: Server, 'hard-drive': HardDrive,
  container: Container, bug: Bug, 'shield-check': ShieldCheck,
  'key-round': KeyRound, fingerprint: Fingerprint, 'scan-face': ScanFace,
  'gamepad-2': Gamepad2, joystick: Joystick, headset: Headset,
  glasses: Glasses, 'mouse-pointer-click': MousePointerClick,
  'app-window': AppWindow, 'layout-dashboard': LayoutDashboard,
  cable: Cable, router: Router, 'radio-tower': RadioTower,
  satellite: Satellite, 'satellite-dish': SatelliteDish, 'qr-code': QrCode,
  'scan-line': ScanLine, barcode: Barcode, 'shopping-cart': ShoppingCart,
  store: Store, 'credit-card': CreditCard, receipt: Receipt,
  bitcoin: Bitcoin, webhook: Webhook, 'git-pull-request': GitPullRequest,
  component: Component, cog: Cog, 'memory-stick': MemoryStick,
  camera: Camera, film: Film, clapperboard: Clapperboard, mic: Mic,
  'mic-vocal': MicVocal, radio: Radio, podcast: Podcast, rss: Rss,
  megaphone: Megaphone, 'share-2': Share2, link: Link, hash: Hash,
  'at-sign': AtSign, mail: Mail, send: Send, inbox: Inbox,
  'file-code': FileCode, 'file-json': FileJson, 'table-2': Table2,
  kanban: Kanban,

  // ── المهارات الشخصية — قيادة ذاتية، إنتاجية، تطوير، دافعية ──
  user: User, 'user-cog': UserCog, 'user-plus': UserPlus,
  'users-round': UsersRound, 'person-standing': PersonStanding,
  footprints: Footprints, sunrise: Sunrise, goal: Goal,
  'battery-charging': BatteryCharging, dumbbell: Dumbbell,
  'heart-pulse': HeartPulse, laugh: Laugh, timer: Timer,
  'alarm-clock': AlarmClock, 'calendar-check': CalendarCheck,
  'calendar-clock': CalendarClock, 'list-todo': ListTodo,
  'clipboard-check': ClipboardCheck, 'check-check': CheckCheck,
  repeat: Repeat, 'refresh-cw': RefreshCw, 'arrow-up-right': ArrowUpRight,
  'map-pin': MapPin, navigation: Navigation, backpack: Backpack,
  speech: Speech, 'message-square-heart': MessageSquareHeart,
  'hand-heart': HandHeart, 'heart-handshake': HeartHandshake,
  feather: Feather, waves: Waves,

  // ── المهارات الاجتماعية — تواصل، شراكات، مجتمعات، تفاوض ──
  contact: Contact, 'messages-square': MessagesSquare,
  'message-square': MessageSquare, 'message-square-quote': MessageSquareQuote,
  quote: Quote, earth: Earth, languages: Languages, hand: Hand,
  'party-popper': PartyPopper, ticket: Ticket, presentation: Presentation,
  building: Building, school: School, accessibility: Accessibility,
  vote: Vote,
};

/**
 * Arabic search terms per icon. The UI is Arabic, so searching the English
 * lucide key alone left most icons unreachable.
 */
const ICON_KEYWORDS: Record<string, string> = {
  brain: 'ذهن عقل تفكير ذكاء معرفة',
  'brain-circuit': 'ذكاء اصطناعي تفكير معرفي علوم معرفية',
  lightbulb: 'فكرة ابتكار إبداع حلول مبتكر',
  target: 'هدف تركيز دقة استهداف',
  award: 'جائزة تميز إنجاز',
  star: 'نجمة تميز تقييم',
  zap: 'طاقة سرعة تحفيز',
  flame: 'شغف حماس دافعية',
  heart: 'قيم إنساني تعاطف',
  shield: 'حماية أمن مخاطر',
  'book-open': 'تعلم قراءة معرفة دراسة',
  code: 'برمجة تطوير مطور كود',
  globe: 'عالمي دولي تعاون شبكة',
  leaf: 'استدامة بيئة نمو',
  rocket: 'انطلاق ريادة تسريع ابتكار',
  crown: 'قيادة تميز ريادة',
  trophy: 'إنجاز فوز تميز',
  medal: 'وسام تميز تقدير',
  'check-circle': 'إنجاز اعتماد تحقق جودة',
  users: 'فريق مجتمع تعاون أفراد',
  'user-check': 'اعتماد كفاءة توظيف',
  settings: 'إعداد ضبط عمليات',
  calculator: 'حساب اقتصاد أرقام محلل',
  palette: 'تصميم فن ألوان إبداع',
  music: 'موسيقى فن وسائط',
  microscope: 'بحث علمي تحليل باحث',
  compass: 'اتجاه استشراف بوصلة مسار',
  'trending-up': 'نمو تحسين أداء تطور',
  'bar-chart-3': 'بيانات تحليل إحصاء رسم بياني',
  'message-circle': 'تواصل حوار رسالة',
  phone: 'اتصال تواصل هاتف',
  network: 'شبكة ربط علاقات بنية',
  cpu: 'معالج تقنية حوسبة أنظمة',
  database: 'بيانات قاعدة تخزين حوكمة',
  cloud: 'سحابة حوسبة سحابية استضافة',
  lock: 'أمن حماية خصوصية',
  key: 'مفتاح صلاحية وصول',
  eye: 'رؤية مراقبة استبصار',
  search: 'بحث استكشاف تحليل',
  'file-text': 'وثيقة تقرير مستند',
  clock: 'وقت إدارة زمن',
  calendar: 'تقويم جدولة تخطيط',
  smile: 'سعادة جودة حياة إيجابية',
  'thumbs-up': 'إعجاب تقدير رضا',
  'graduation-cap': 'تعليم تخرج تدريب أكاديمي',
  briefcase: 'مهني عمل وظيفة أعمال',
  'dollar-sign': 'مال اقتصاد تمويل',
  wallet: 'محفظة مال مالية',
  'piggy-bank': 'ادخار مالية استثمار',
  activity: 'نشاط أداء حيوية',
  bike: 'حركة نشاط رياضة',
  package: 'منتج حزمة تسليم',
  gift: 'هدية مكافأة تقدير',
  tag: 'وسم تصنيف علامة',
  bell: 'تنبيه إشعار',
  video: 'فيديو محتوى وسائط',
  monitor: 'شاشة حاسوب رقمي',
  smartphone: 'جوال تطبيقات رقمي',
  wifi: 'شبكة اتصال لاسلكي',
  sun: 'إشراق طاقة تفاؤل',
  moon: 'ليل هدوء توازن',
  wind: 'تغيير حركة',
  droplet: 'ماء استدامة نقاء',
  mountain: 'تحدي طموح قمة',
  wrench: 'صيانة أدوات هندسة',
  hammer: 'بناء صناعة تنفيذ',
  pen: 'كتابة تحرير محتوى',
  'edit-3': 'تحرير كتابة تعديل',
  handshake: 'شراكة تعاون اتفاق تفاوض',
  swords: 'تحدي منافسة',
  gauge: 'قياس أداء كفاءة مؤشر',
  layers: 'طبقات نماذج بنية',
  map: 'خريطة مسار تخطيط',
  'grid-2x2': 'شبكة تنظيم',
  'layout-grid': 'تخطيط تنظيم واجهة',

  // ذهنية
  atom: 'علوم بحث ذرة معرفة',
  dna: 'بحث علوم تكوين',
  'flask-conical': 'تجربة بحث مختبر علوم',
  telescope: 'استشراف مستقبل رؤية بعيدة',
  binoculars: 'استكشاف رصد استشراف',
  radar: 'رصد استشراف مخاطر مسح',
  puzzle: 'حل مشكلات تفكير حلول',
  workflow: 'عمليات مهندس سير عمل',
  'git-branch': 'تفرع سيناريو مسارات بدائل',
  'git-merge': 'دمج توافق تكامل',
  waypoints: 'مسارات تخطيط محطات',
  split: 'تقسيم تحليل بدائل',
  combine: 'دمج تكامل تجميع',
  scale: 'موازنة قرار عدالة سياسات',
  gavel: 'قرار حوكمة سياسات تشريع',
  landmark: 'مؤسسة حوكمة اقتصاد سياسات',
  'scroll-text': 'سياسة وثيقة تشريع',
  'clipboard-list': 'خطة مهام تحليل أعمال',
  'list-checks': 'مهام إنجاز تدقيق',
  'notebook-pen': 'بحث تدوين دراسة',
  route: 'مسار رحلة تخطيط',
  milestone: 'مرحلة إنجاز محطة علامة',
  signpost: 'اتجاه توجيه مسار',
  blocks: 'نماذج بناء مكونات',
  boxes: 'نماذج أعمال مكونات',
  shapes: 'تصميم نماذج أشكال',
  'pen-tool': 'تصميم تفكير تصميمي',
  ruler: 'قياس تصميم دقة',
  'pencil-ruler': 'تصميم تخطيط نماذج',
  'drafting-compass': 'تصميم هندسة تخطيط',
  recycle: 'استدامة تحول تدوير',
  sprout: 'نمو تطوير استدامة بذرة',
  'tree-deciduous': 'استدامة نمو بيئة',
  'chart-pie': 'بيانات تحليل إحصاء نسب',
  'line-chart': 'بيانات اتجاه تحليل اقتصادي',
  'chart-no-axes-combined': 'نمو تحليل أداء بيانات',
  sigma: 'إحصاء رياضيات تحليل بيانات',
  percent: 'نسبة إحصاء تحليل',
  coins: 'اقتصاد مال تمويل',
  banknote: 'اقتصاد مال تمويل',
  'triangle-alert': 'مخاطر تحذير تحليل مخاطر',
  'shield-alert': 'مخاطر أمن إنذار',
  crosshair: 'دقة استهداف تركيز',
  focus: 'تركيز دقة انتباه',
  sparkles: 'ابتكار إبداع تميز',
  gem: 'قيمة تميز جوهر',
  anchor: 'ثبات رسوخ مرجع',
  flag: 'هدف مبادرة راية',
  bookmark: 'مرجع حفظ معرفة',
  library: 'معرفة مكتبة إدارة معرفة',
  archive: 'أرشيف معرفة توثيق',
  'folder-tree': 'تنظيم معرفة هيكل تصنيف',
  'sliders-horizontal': 'ضبط تحسين معايرة',
  filter: 'تصفية تحليل فرز',
  infinity: 'استمرارية لانهائي تطوير',
  hourglass: 'وقت مستقبل زمن',
  'building-2': 'مؤسسة مدينة تخطيط حضري',

  // رقمية
  bot: 'ذكاء اصطناعي روبوت أتمتة',
  'circuit-board': 'إلكترونيات إنترنت الأشياء أنظمة',
  binary: 'بيانات رقمي ثنائي برمجة',
  terminal: 'برمجة أوامر مطور',
  server: 'خادم استضافة بنية تحتية',
  'hard-drive': 'تخزين بيانات قرص',
  container: 'حاويات نشر تشغيل',
  bug: 'خطأ قياس جودة برمجة',
  'shield-check': 'أمن سيبراني حماية تحقق',
  'key-round': 'تشفير أمن مفتاح',
  fingerprint: 'هوية أمن بصمة',
  'scan-face': 'تعرف وجه ذكاء اصطناعي رؤية',
  'gamepad-2': 'ألعاب تطوير ألعاب',
  joystick: 'ألعاب تحكم',
  headset: 'واقع افتراضي دعم صوت',
  glasses: 'واقع معزز نظارة رؤية',
  'mouse-pointer-click': 'تفاعل تجربة مستخدم نقر',
  'app-window': 'تطبيق واجهة برمجة',
  'layout-dashboard': 'لوحة تحكم تحليل واجهة',
  cable: 'شبكات توصيل',
  router: 'شبكات موجه اتصال',
  'radio-tower': 'بث اتصالات شبكة',
  satellite: 'اتصالات فضاء تقنية',
  'satellite-dish': 'بث اتصالات استقبال',
  'qr-code': 'رمز مسح رقمي',
  'scan-line': 'مسح رقمنة',
  barcode: 'باركود منتج تجارة',
  'shopping-cart': 'تجارة إلكترونية تسوق',
  store: 'متجر تجارة إلكترونية',
  'credit-card': 'دفع تقنية مالية',
  receipt: 'فاتورة مالية تجارة',
  bitcoin: 'تقنية مالية عملات رقمية',
  webhook: 'تكامل ربط برمجة',
  'git-pull-request': 'برمجة تعاون مراجعة',
  component: 'مكون واجهة تصميم',
  cog: 'أتمتة إعداد عمليات',
  'memory-stick': 'ذاكرة تخزين عتاد',
  camera: 'تصوير محتوى وسائط',
  film: 'فيديو إنتاج وسائط',
  clapperboard: 'إنتاج محتوى وسائط',
  mic: 'صوت تسجيل محتوى',
  'mic-vocal': 'صوت بودكاست محتوى',
  radio: 'بث إعلام صوت',
  podcast: 'بودكاست محتوى صوت',
  rss: 'محتوى نشر تغذية',
  megaphone: 'تسويق إعلان ترويج صوت',
  'share-2': 'مشاركة شبكات تواصل',
  link: 'رابط ربط شبكة',
  hash: 'وسم هاشتاق تصنيف',
  'at-sign': 'بريد تواصل معرف',
  mail: 'بريد رسالة تواصل',
  send: 'إرسال نشر تواصل',
  inbox: 'وارد رسائل تنظيم',
  'file-code': 'كود ملف برمجة',
  'file-json': 'بيانات ملف برمجة',
  'table-2': 'جدول بيانات تحليل',
  kanban: 'إدارة مشاريع مهام لوحة',

  // شخصية
  user: 'فرد شخصي ذات',
  'user-cog': 'تطوير ذات إعداد شخصي',
  'user-plus': 'تمكين توظيف مواهب',
  'users-round': 'فريق مجتمع أفراد',
  'person-standing': 'ذات فرد وقفة ثقة',
  footprints: 'رحلة خطوات مسار تقدم',
  sunrise: 'بداية إشراق تحفيز',
  goal: 'هدف إنجاز طموح',
  'battery-charging': 'طاقة دافعية شحن',
  dumbbell: 'تدريب مرونة قوة أداء',
  'heart-pulse': 'صحة جودة حياة مرونة',
  laugh: 'إيجابية سعادة تحفيز',
  timer: 'وقت إنتاجية توقيت',
  'alarm-clock': 'وقت عادات تذكير',
  'calendar-check': 'التزام عادات إنجاز',
  'calendar-clock': 'جدولة وقت تخطيط',
  'list-todo': 'مهام إنتاجية تنظيم',
  'clipboard-check': 'إنجاز تدقيق مهام',
  'check-check': 'إتمام إنجاز تحقق',
  repeat: 'عادات تكرار استمرار',
  'refresh-cw': 'تجديد تغيير تحديث',
  'arrow-up-right': 'تقدم نمو ارتقاء',
  'map-pin': 'موقع تحديد وجهة',
  navigation: 'توجيه ملاحة اتجاه',
  backpack: 'رحلة تعلم استعداد',
  speech: 'خطابة تواصل إلقاء',
  'message-square-heart': 'تحفيز دعم تواصل',
  'hand-heart': 'عطاء تمكين دعم تطوع',
  'heart-handshake': 'قيم شراكة تعاون ثقة',
  feather: 'خفة كتابة إبداع',
  waves: 'مرونة تدفق توازن',

  // اجتماعية
  contact: 'علاقات جهة تواصل',
  'messages-square': 'حوار نقاش تواصل',
  'message-square': 'رسالة حوار تواصل',
  'message-square-quote': 'اقتباس حوار رأي',
  quote: 'اقتباس رأي تأثير',
  earth: 'عالمي دولي تعاون كوكب',
  languages: 'لغات ترجمة ثقافة دبلوماسية',
  hand: 'مشاركة تطوع مساعدة',
  'party-popper': 'احتفاء فعالية إنجاز',
  ticket: 'فعالية تذكرة حضور',
  presentation: 'ورشة عرض تقديم تدريب',
  building: 'مؤسسة منظمة ثقافة مؤسسية',
  school: 'مدرسة تعليم مجتمع',
  accessibility: 'شمول إتاحة مجتمع',
  vote: 'مشاركة تصويت توافق',
};

export function IconPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const filtered = Object.entries(ICON_MAP).filter(([name]) =>
    !query || name.includes(query) || (ICON_KEYWORDS[name] ?? '').includes(query)
  );
  const SelectedIcon = value && ICON_MAP[value] ? ICON_MAP[value] : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-2 w-full border border-input rounded-md px-3 py-2 text-sm bg-background hover:bg-muted transition-colors text-right"
        >
          {SelectedIcon
            ? <><SelectedIcon className="h-4 w-4 flex-shrink-0" /><span className="font-mono text-xs flex-1 text-right">{value}</span></>
            : <span className="text-muted-foreground flex-1 text-right">اختر أيقونة...</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-3" align="start">
        <input
          autoFocus
          placeholder="بحث بالعربية أو بالاسم..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-full border border-input rounded-md px-2 py-1.5 text-sm mb-3 bg-background outline-none focus:ring-1 focus:ring-ring text-right"
        />
        <div className="grid grid-cols-7 gap-1 max-h-52 overflow-y-auto">
          {filtered.map(([name, Icon]) => (
            <button
              key={name}
              type="button"
              title={name}
              onClick={() => { onChange(name); setOpen(false); setQ(''); }}
              className={`flex items-center justify-center p-1.5 rounded hover:bg-muted transition-colors ${value === name ? 'bg-primary text-primary-foreground' : ''}`}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="col-span-7 text-center text-xs text-muted-foreground pt-2py-4">لا نتائج</p>
          )}
        </div>
        {value && (
          <button
            type="button"
            onClick={() => { onChange(''); setOpen(false); }}
            className="mt-2 w-full text-xs text-destructive hover:underline text-center"
          >
            مسح الأيقونة
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
