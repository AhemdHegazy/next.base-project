import { useEffect, useState } from 'react';
import { Copy, Check, Share2, Link2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { teacherApi } from '@/services/teacherApiService';
import { useAuth } from '@/contexts/AuthContext';

export function TeacherInviteCard() {
  const { user } = useAuth();
  const [code, setCode] = useState<string | null>(null);
  const [seatsLeft, setSeatsLeft] = useState<number | null>(null);
  const [studentsCount, setStudentsCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    teacherApi.invite.link()
      .then((r) => {
        setCode(r.data.code);
        setSeatsLeft(r.data.seats_left);
        setStudentsCount(r.data.students_count);
      })
      .catch(() => toast.error('فشل تحميل رابط التسجيل'))
      .finally(() => setLoading(false));
  }, []);

  const inviteUrl = code ? `${window.location.origin}/join/${code}` : '';

  const copy = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast.success('تم نسخ الرابط');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('تعذّر نسخ الرابط');
    }
  };

  const shareWhatsApp = () => {
    if (!inviteUrl) return;

    // The asterisks are WhatsApp's bold markup, not literal characters — the platform
    // name renders emphasised in the chat. The group is named after the facilitator so
    // a student receiving several invites can tell whose link they opened.
    const group = user?.name ? ` (مجموعة الميسر ${user.name})` : '';
    const msg = `مرحباً، سجّل في منصة *رحلة المعرفة بمهارات المستقبل* عبر هذا الرابط لتنضم إلى مجموعتي${group}\n${inviteUrl}`;

    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <Card
      dir="rtl"
      className="relative mb-6 overflow-hidden border-primary/30 bg-gradient-to-l from-primary/10 via-primary/5 to-transparent p-5"
    >
      {/* Flash / shine sweep — reuses the existing `animate-shimmer` keyframe. */}
      <div className="pointer-events-none absolute inset-0 -translate-x-full animate-shimmer
                      bg-gradient-to-r from-transparent via-white/40 to-transparent -skew-x-12" />

      <div className="relative flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Link2 className="h-4 w-4" />
            رابط تسجيل الطلاب الخاص بك
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            شارك هذا الرابط مع طلابك — كل من يسجّل عبره ينضم تلقائياً إلى مجموعتك.
            {seatsLeft !== null && (
              <span className="mr-1 font-medium text-foreground"> (مقاعد متبقية: <span dir="ltr">{seatsLeft}</span>)</span>
            )}
          </p>

          <div className="mt-2 flex items-center gap-2 rounded-lg border bg-background/70 px-3 py-2">
            {loading ? (
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> جارٍ التحميل…
              </span>
            ) : (
              <code dir="ltr" className="flex-1 truncate text-sm">{inviteUrl || '—'}</code>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button onClick={copy} disabled={!inviteUrl} className="gap-2">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'تم النسخ' : 'نسخ الرابط'}
          </Button>
          <Button onClick={shareWhatsApp} disabled={!inviteUrl} variant="outline"
                  className="gap-2 border-emerald-500 text-emerald-600 hover:bg-emerald-50">
            <Share2 className="h-4 w-4" />
            واتساب
          </Button>
        </div>
      </div>
    </Card>
  );
}
