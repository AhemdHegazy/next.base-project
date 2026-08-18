import { useNavigate } from 'react-router-dom';
import { UserCircle, Bell, LogOut, ChevronDown } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/contexts/AuthContext';

interface UserMenuProps {
  onLogoutRequest: () => void;
  /**
   * Overrides the role subtitle under the name (e.g. a student's «جواز المعرفة» /
   * «المؤثر المهاري»). Passed by StudentLayout from useAchievement() so this shared
   * menu stays provider-agnostic — admin/manager/teacher pass nothing and keep
   * their ROLE_LABELS subtitle.
   */
  titleOverride?: string;
}

function getInitials(name?: string | null, email?: string): string {
  if (name) {
    const parts = name.trim().split(/\s+/);
    return parts.length >= 2
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : parts[0].slice(0, 2).toUpperCase();
  }
  return email ? email[0].toUpperCase() : 'U';
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'مشرف',
  manager: 'منسق',
  teacher: 'ميسر',
  student: 'طالب',
};

export function UserMenu({ onLogoutRequest, titleOverride }: UserMenuProps) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const initials = getInitials(user?.name, user?.email);
  const roleLabel = titleOverride ?? (user?.role ? ROLE_LABELS[user.role] : '');
  const isStudent = user?.role === 'student';
  const rolePath = user?.role ?? 'admin';
  const profilePath      = isStudent ? '/profile'       : `/${rolePath}/profile`;
  const notificationsPath = isStudent ? '/notifications' : `/${rolePath}/notifications`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          dir="rtl"
          className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-muted transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="قائمة المستخدم"
        >
          <Avatar className="h-8 w-8 shrink-0">
            {user?.avatar_url && <AvatarImage src={user.avatar_url} alt={user?.name ?? ''} />}
            <AvatarFallback className="text-xs font-semibold bg-primary text-primary-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>

          <div className="hidden sm:flex flex-col text-right leading-tight max-w-[140px]">
            <span className="text-sm font-medium truncate text-foreground">{user?.name ?? 'المستخدم'}</span>
            <span className="text-[11px] text-muted-foreground truncate">{roleLabel}</span>
          </div>

          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" dir="rtl" className="w-56" sideOffset={6}>
        {/* User info header */}
        <DropdownMenuLabel className="py-2">
          <div className="flex flex-col text-right gap-0.5">
            <span className="font-semibold text-foreground text-sm truncate">{user?.name ?? 'المستخدم'}</span>
            <span className="text-xs text-muted-foreground pt-2font-normal truncate">{user?.email}</span>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          className="flex items-center gap-2 cursor-pointer"
          onClick={() => navigate(profilePath)}
        >
          <UserCircle className="h-4 w-4 text-muted-foreground shrink-0" />
          <span>الملف الشخصي</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          className="flex items-center gap-2 cursor-pointer"
          onClick={() => navigate(notificationsPath)}
        >
          <Bell className="h-4 w-4 text-muted-foreground shrink-0" />
          <span>الإشعارات</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          className="flex items-center gap-2 cursor-pointer text-destructive focus:text-destructive focus:bg-destructive/10"
          onClick={onLogoutRequest}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>تسجيل الخروج</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
