import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Pin, Star, CheckCheck } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

interface StudentStat {
  student_id: number;
  name: string;
  posts_count: number;
  reactions_count: number;
  comments_count: number;
  submission_status: string;
  grade_awarded?: number | null;
}

interface PostItem {
  id: number;
  author?: { id: number; name: string } | null;
  category?: { id: number; name_ar: string } | null;
  content_json: Record<string, string>;
  is_pinned: boolean;
  is_nominated: boolean;
  reactions_count: number;
  comments_count: number;
  created_at?: string;
}

interface StepInfo { id: number; title_ar: string; type: string }

interface EngagementData {
  step: StepInfo;
  stats: StudentStat[];
  posts: PostItem[];
}

const STATUS_COLOR: Record<string, string> = {
  not_started: 'bg-gray-100 text-gray-600',
  in_progress: 'bg-blue-100 text-blue-700',
  submitted:   'bg-amber-100 text-amber-700',
  approved:    'bg-green-100 text-green-700',
};
const STATUS_LABEL: Record<string, string> = {
  not_started: 'لم تبدأ', in_progress: 'جارٍ', submitted: 'قيد المراجعة', approved: 'معتمدة',
};

export default function CommunityOverview() {
  const { stepId } = useParams<{ stepId: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<EngagementData | null>(null);
  const [loading, setLoading] = useState(true);
  const [bulkTier, setBulkTier] = useState<'upper' | 'lower'>('upper');
  const [bulking, setBulking] = useState(false);

  const load = () => {
    setLoading(true);
    teacherApi.community.engagement(Number(stepId))
      .then(r => {
        const d = r.data as EngagementData | { data: EngagementData };
        setData('step' in (d as EngagementData) ? d as EngagementData : (d as { data: EngagementData }).data);
      })
      .catch(() => toast.error('فشل تحميل البيانات'))
      .finally(() => setLoading(false));
  };

  useEffect(load, [stepId]);

  const togglePin = async (postId: number) => {
    try {
      await teacherApi.community.pin(postId);
      toast.success('تم تحديث التثبيت');
      load();
    } catch { toast.error('فشل التثبيت'); }
  };

  const toggleNominate = async (postId: number) => {
    try {
      await teacherApi.community.nominate(postId);
      toast.success('تم تحديث الترشيح');
      load();
    } catch { toast.error('فشل الترشيح'); }
  };

  const bulkApprove = async () => {
    setBulking(true);
    try {
      const res = await teacherApi.community.bulkApprove(Number(stepId), bulkTier);
      const count = (res.data as { data?: { approved: number } } | { approved: number });
      const approved = 'data' in count && count.data ? count.data.approved : (count as { approved: number }).approved;
      toast.success(`تم اعتماد ${approved} تقديم`);
      load();
    } catch { toast.error('فشل الاعتماد الجماعي'); }
    finally { setBulking(false); }
  };

  const MAP_FIELD_LABELS: Record<string, string> = {
    description: 'الوصف', uses_in_life: 'الاستخدام', impact_on_society: 'التأثير',
    skill_name: 'المهارة', concept_objective: 'المفهوم', associated_values: 'القيم',
    governing_principles: 'المبادئ', how_to_use: 'طريقة الاستخدام',
    mature_behaviors: 'السلوكيات', application_contexts: 'السياقات',
  };

  return (
    <TeacherLayout>
      <div className="space-y-6" dir="rtl">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
            <ArrowRight className="h-4 w-4 ml-1" />
            رجوع
          </Button>
          <h1 className="text-xl font-bold">{data?.step.title_ar ?? 'نظرة عامة على النشاط الجماعي'}</h1>
        </div>

        {loading && <div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div>}

        {!loading && data && (
          <>
            {/* Bulk approve */}
            <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
              <CheckCheck className="h-5 w-5 text-muted-foreground shrink-0" />
              <span className="text-sm font-medium">اعتماد جماعي للتقديمات المنتظرة</span>
              <div className="flex items-center gap-2 mr-auto">
                <Select value={bulkTier} onValueChange={v => setBulkTier(v as 'upper' | 'lower')}>
                  <SelectTrigger className="w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upper">مؤثر</SelectItem>
                    <SelectItem value="lower">عادي</SelectItem>
                  </SelectContent>
                </Select>
                <Button size="sm" onClick={bulkApprove} disabled={bulking}>
                  {bulking ? 'جارٍ…' : 'اعتماد'}
                </Button>
              </div>
            </div>

            {/* Engagement table */}
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">الطالب</TableHead>
                    <TableHead className="text-right">منشورات</TableHead>
                    <TableHead className="text-right">تفاعلات</TableHead>
                    <TableHead className="text-right">تعليقات</TableHead>
                    <TableHead className="text-right">الحالة</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.stats.map(s => (
                    <TableRow key={s.student_id}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell>{s.posts_count}</TableCell>
                      <TableCell>{s.reactions_count}</TableCell>
                      <TableCell>{s.comments_count}</TableCell>
                      <TableCell>
                        <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', STATUS_COLOR[s.submission_status])}>
                          {STATUS_LABEL[s.submission_status]}
                          {s.grade_awarded != null && ` · ${s.grade_awarded}`}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Posts */}
            <div className="space-y-3">
              <h2 className="font-semibold">المنشورات ({data.posts.length})</h2>
              {data.posts.map(post => (
                <div
                  key={post.id}
                  className={cn(
                    'rounded-xl border bg-card p-4 space-y-3',
                    post.is_pinned && 'border-amber-300',
                    post.is_nominated && 'border-purple-300'
                  )}
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <span className="font-medium text-sm">{post.author?.name ?? '—'}</span>
                      {post.category && <Badge variant="outline" className="mr-2 text-xs">{post.category.name_ar}</Badge>}
                    </div>
                    <div className="flex items-center gap-2">
                      {post.is_nominated && <span className="text-xs text-purple-600 font-medium">⭐ مرشحة</span>}
                      {post.is_pinned && <span className="text-xs text-amber-600 font-medium">📌 مثبت</span>}
                      <Button size="sm" variant="ghost" onClick={() => togglePin(post.id)} title="تثبيت">
                        <Pin className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => toggleNominate(post.id)} title="ترشيح للتميز">
                        <Star className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1 text-sm">
                    {Object.entries(post.content_json).map(([k, v]) => (
                      <div key={k}>
                        <span className="font-medium text-xs text-muted-foreground pt-2">{MAP_FIELD_LABELS[k] ?? k}: </span>
                        <span>{v}</span>
                      </div>
                    ))}
                  </div>
                  <div className="text-xs text-muted-foreground pt-2">
                    {post.reactions_count} تفاعل · {post.comments_count} تعليق
                  </div>
                </div>
              ))}
              {data.posts.length === 0 && (
                <p className="text-center text-muted-foreground text-sm py-6">لا توجد منشورات بعد</p>
              )}
            </div>
          </>
        )}
      </div>
    </TeacherLayout>
  );
}
