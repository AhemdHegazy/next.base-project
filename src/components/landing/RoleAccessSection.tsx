import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ClipboardPaste, GraduationCap, BriefcaseBusiness, UsersRound, LogIn, UserPlus, Link2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

/** Pull a teacher invite code from a full /join URL, path fragment, or bare code. */
export function extractInviteCode(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  try {
    const u = new URL(trimmed)
    const m = u.pathname.match(/\/join\/([^/?#]+)/i)
    if (m?.[1]) return decodeURIComponent(m[1])
  } catch {
    /* not an absolute URL */
  }

  const pathMatch = trimmed.match(/(?:^|\/)join\/([^/?#\s]+)/i)
  if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1])

  if (/^[A-Za-z0-9_-]{4,64}$/.test(trimmed)) return trimmed
  return null
}

type RoleCard = {
  key: 'student' | 'teacher' | 'manager'
  title: string
  desc: string
  icon: typeof GraduationCap
  accent: string
  accentSoft: string
  loginPath: string
  registerPath?: string
  registerViaInvite?: boolean
}

const ROLES: RoleCard[] = [
  {
    key: 'student',
    title: 'طالب',
    desc: 'ادخل برحلتك المهارية أو انضم عبر رابط الميسّر',
    icon: GraduationCap,
    accent: '#38a093',
    accentSoft: 'rgba(56,160,147,0.12)',
    loginPath: '/login',
    registerViaInvite: true,
  },
  {
    key: 'teacher',
    title: 'ميسّر',
    desc: 'تابع طلابك، سجّل الحضور، وراجع التقديمات',
    icon: UsersRound,
    accent: '#e86a4a',
    accentSoft: 'rgba(232,106,74,0.12)',
    loginPath: '/teacher/login',
    registerPath: '/teacher/register',
  },
  {
    key: 'manager',
    title: 'منسق',
    desc: 'أدِر الإدارات والمدارس والميسرين في منطقتك',
    icon: BriefcaseBusiness,
    accent: '#244450',
    accentSoft: 'rgba(36,68,80,0.12)',
    loginPath: '/manager/login',
    registerPath: '/manager/register',
  },
]

/**
 * Landing “who are you?” gate — login / register per role. Student registration
 * needs a teacher invite URL, so that path opens a paste dialog instead of a form.
 */
export function RoleAccessSection() {
  const navigate = useNavigate()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteInput, setInviteInput] = useState('')
  const [inviteError, setInviteError] = useState<string | null>(null)

  const openInvite = () => {
    setInviteInput('')
    setInviteError(null)
    setInviteOpen(true)
  }

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (!text.trim()) {
        toast.error('الحافظة فارغة')
        return
      }
      setInviteInput(text.trim())
      setInviteError(null)
    } catch {
      toast.error('تعذّر القراءة من الحافظة — الصق الرابط يدوياً')
    }
  }

  const submitInvite = () => {
    const code = extractInviteCode(inviteInput)
    if (!code) {
      setInviteError('الصق رابط دعوة الميسّر كاملاً أو رمز الدعوة')
      return
    }
    setInviteOpen(false)
    navigate(`/join/${code}`)
  }

  return (
    <>
      <section id="access" className="relative py-20 px-4 overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at top, rgba(56,160,147,0.08), transparent 55%), radial-gradient(ellipse at bottom left, rgba(232,106,74,0.06), transparent 45%)',
          }}
        />
        <div className="relative max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <span className="text-sm font-medium text-[#e86a4a] uppercase tracking-wider">
              ابدأ من هنا
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mt-2 leading-relaxed">
              كيف تريد الدخول؟
            </h2>
            <p className="text-muted-foreground mt-3 max-w-xl mx-auto leading-relaxed">
              اختر دورك للمتابعة إلى تسجيل الدخول أو إنشاء حساب جديد
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ROLES.map((role) => {
              const Icon = role.icon
              return (
                <div
                  key={role.key}
                  className="group relative flex flex-col rounded-2xl border bg-card p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_16px_40px_rgba(36,68,80,0.12)]"
                  style={{ borderColor: 'transparent', boxShadow: `inset 0 0 0 1px ${role.accent}22` }}
                >
                  <div
                    className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-110"
                    style={{ background: role.accentSoft, color: role.accent }}
                  >
                    <Icon className="h-7 w-7" strokeWidth={1.75} />
                  </div>
                  <h3 className="text-xl font-bold text-foreground leading-relaxed">{role.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed flex-1">{role.desc}</p>

                  <div className="mt-6 flex flex-col gap-2">
                    <Button
                      className="w-full gap-2 text-white hover:opacity-95"
                      style={{ backgroundColor: role.accent }}
                      onClick={() => navigate(role.loginPath)}
                    >
                      <LogIn className="h-4 w-4" />
                      تسجيل الدخول
                    </Button>
                    {role.registerViaInvite ? (
                      <Button
                        variant="outline"
                        className="w-full gap-2"
                        style={{ borderColor: `${role.accent}55`, color: role.accent }}
                        onClick={openInvite}
                      >
                        <UserPlus className="h-4 w-4" />
                        إنشاء حساب
                      </Button>
                    ) : role.registerPath ? (
                      <Button
                        variant="outline"
                        className="w-full gap-2"
                        style={{ borderColor: `${role.accent}55`, color: role.accent }}
                        onClick={() => navigate(role.registerPath!)}
                      >
                        <UserPlus className="h-4 w-4" />
                        إنشاء حساب
                      </Button>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-md" dir="rtl">
          <DialogHeader className="space-y-2 text-right sm:text-right">
            <DialogTitle className="text-xl leading-relaxed tracking-normal">
              انضم كطالب
            </DialogTitle>
            <DialogDescription className="leading-relaxed">
              الصق رابط الدعوة الذي وصلك من الميسّر للانتقال إلى صفحة التسجيل
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="invite-url">رابط الدعوة</Label>
            <div className="relative">
              <Link2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="invite-url"
                dir="ltr"
                className={cn(
                  'pr-10 pl-11 text-left font-mono text-sm',
                  inviteError && 'border-destructive',
                )}
                placeholder="https://…/join/XXXX"
                value={inviteInput}
                onChange={(e) => {
                  setInviteInput(e.target.value)
                  setInviteError(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitInvite()
                }}
              />
              <button
                type="button"
                onClick={() => void pasteFromClipboard()}
                className="absolute left-1.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                title="لصق من الحافظة"
                aria-label="لصق من الحافظة"
              >
                <ClipboardPaste className="h-4 w-4" />
              </button>
            </div>
            {inviteError && <p className="text-xs text-destructive">{inviteError}</p>}
          </div>

          <DialogFooter className="gap-2 sm:justify-start">
            <Button className="bg-[#38a093] hover:bg-[#38a093]/90 text-white" onClick={submitInvite}>
              متابعة التسجيل
            </Button>
            <Button variant="outline" onClick={() => setInviteOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Smooth-scroll to the role access section (used by hero / nav CTAs). */
export function scrollToAccessSection() {
  document.getElementById('access')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
