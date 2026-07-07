import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { ThumbsUp, Lightbulb, Sparkles, MessageCircle, Send, CheckCircle } from 'lucide-react';
import { studentApi } from '@/services/studentApiService';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { StepData } from '@/pages/student/StepViewPage';
import type { StepSubmissionSummary } from '@/types/journey';

interface Category { id: number; name_ar: string; name_en?: string }

interface GroupPost {
  id: number;
  category_id: number;
  category?: Category | null;
  author?: { id: number; name: string };
  content_json: Record<string, string>;
  is_pinned: boolean;
  is_nominated: boolean;
  is_mine: boolean;
  reactions: Record<string, number>;
  my_reactions: string[];
}

interface BoardData {
  posts: GroupPost[];
  categories: Category[];
}

const MAP_FIELDS: [string, string][] = [
  ['skill_name',          'اسم المهارة'],
  ['concept_objective',   'المفهوم والهدف'],
  ['associated_values',   'القيم المرتبطة'],
  ['governing_principles','المبادئ الحاكمة'],
  ['how_to_use',          'طريقة الاستخدام'],
  ['mature_behaviors',    'السلوكيات الناضجة'],
  ['application_contexts','سياقات التطبيق'],
];

const REACTION_ICONS: Record<string, React.ReactNode> = {
  like:     <ThumbsUp className="h-3.5 w-3.5" />,
  helpful:  <Lightbulb className="h-3.5 w-3.5" />,
  inspired: <Sparkles className="h-3.5 w-3.5" />,
};

function MapCard({ post, onReact, onCommentAdded }: {
  post: GroupPost;
  onReact: (postId: number, type: string) => void;
  onCommentAdded: () => void;
}) {
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<{ id: number; body: string; author?: { name: string } }[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [sending, setSending] = useState(false);

  const loadComments = async () => {
    try {
      const res = await studentApi.posts.comments(post.id);
      const data = res.data as typeof comments | { data: typeof comments };
      setComments(Array.isArray(data) ? data : (data as { data: typeof comments }).data ?? []);
    } catch { /* silent */ }
  };

  const sendComment = async () => {
    if (!commentBody.trim()) return;
    setSending(true);
    try {
      await studentApi.posts.addComment(post.id, commentBody);
      setCommentBody('');
      loadComments();
      onCommentAdded();
    } catch {
      toast.error('فشل إرسال التعليق');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={cn(
      'rounded-xl border bg-card p-4 space-y-3',
      post.is_pinned && 'border-amber-300',
      post.is_nominated && 'border-purple-300 bg-purple-50/20 dark:bg-purple-950/20'
    )}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm">{post.author?.name ?? 'مجهول'}</span>
          {post.is_mine && <span className="text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded">أنت</span>}
          {post.is_pinned && <span className="text-xs text-amber-600">📌</span>}
          {post.is_nominated && <span className="text-xs text-purple-600 font-medium">⭐ مرشحة</span>}
        </div>
        {post.category && (
          <span className="text-xs bg-muted px-2 py-0.5 rounded-full text-muted-foreground">{post.category.name_ar}</span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2">
        {MAP_FIELDS.map(([key, label]) => post.content_json[key] && (
          <div key={key}>
            <span className="text-xs font-medium text-muted-foreground block">{label}</span>
            <span className="text-sm">{post.content_json[key]}</span>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1.5 border-t pt-2 flex-wrap">
        {Object.entries(REACTION_ICONS).map(([type, icon]) => (
          <button
            key={type}
            onClick={() => onReact(post.id, type)}
            className={cn(
              'flex items-center gap-1 text-xs px-2 py-1 rounded-full border transition-colors',
              post.my_reactions.includes(type)
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-transparent hover:border-muted-foreground/30 text-muted-foreground'
            )}
          >
            {icon}
            <span>{post.reactions[type] ?? 0}</span>
          </button>
        ))}
        <button
          onClick={() => { if (!showComments) loadComments(); setShowComments(p => !p); }}
          className="flex items-center gap-1 text-xs text-muted-foreground mr-auto hover:text-foreground"
        >
          <MessageCircle className="h-3.5 w-3.5" />
        </button>
      </div>

      {showComments && (
        <div className="space-y-2 border-t pt-2">
          {comments.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-1">لا توجد تعليقات بعد</p>
          )}
          {comments.map(c => (
            <div key={c.id} className="text-xs">
              <span className="font-medium">{c.author?.name}: </span>
              <span className="text-muted-foreground">{c.body}</span>
            </div>
          ))}
          <div className="flex gap-2">
            <Textarea
              rows={1}
              placeholder="تعليق…"
              value={commentBody}
              onChange={e => setCommentBody(e.target.value)}
              className="resize-none text-sm"
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendComment(); } }}
            />
            <Button size="sm" variant="ghost" onClick={sendComment} disabled={sending}>
              <Send className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

interface Props {
  step: StepData;
  submission: StepSubmissionSummary | null;
  readOnly: boolean;
  onRefresh: () => void;
}

export default function KnowledgeMapStep({ step, submission, readOnly, onRefresh }: Props) {
  const [boardData, setBoardData] = useState<BoardData>({ posts: [], categories: [] });
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [activeTab, setActiveTab] = useState<number | 'all'>('all');
  const [form, setForm] = useState<Record<string, string>>({});
  const [categoryId, setCategoryId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadPosts = async () => {
    try {
      const res = await studentApi.steps.board(step.id);
      const raw = res.data as BoardData | { data: BoardData };
      let payload: BoardData;
      if ('data' in raw && raw.data && 'posts' in (raw.data as BoardData)) {
        payload = raw.data as BoardData;
      } else if ('posts' in raw) {
        payload = raw as BoardData;
      } else {
        payload = { posts: [], categories: [] };
      }
      setBoardData(payload);
    } catch {
      toast.error('فشل تحميل الخرائط');
    } finally {
      setLoadingPosts(false);
    }
  };

  useEffect(() => { loadPosts(); }, [step.id]);

  const handleReact = async (postId: number, type: string) => {
    try {
      await studentApi.posts.react(postId, type);
      loadPosts();
    } catch {
      toast.error('فشل التفاعل');
    }
  };

  const submitMap = async () => {
    const missing = MAP_FIELDS.filter(([k]) => !form[k]?.trim());
    if (missing.length > 0) {
      toast.error('يجب ملء جميع حقول الخريطة');
      return;
    }
    if (!categoryId && boardData.categories.length > 0) {
      toast.error('يجب اختيار المجال');
      return;
    }
    setSubmitting(true);
    try {
      await studentApi.steps.createPost(step.id, {
        category_id: Number(categoryId) || boardData.categories[0]?.id || 1,
        content_json: form,
      });
      toast.success('تم إرسال خريطة المعرفة');
      setForm({});
      setCategoryId('');
      loadPosts();
      onRefresh();
    } catch {
      toast.error('فشل الإرسال');
    } finally {
      setSubmitting(false);
    }
  };

  const { posts, categories } = boardData;

  const myPostForTab = activeTab === 'all'
    ? posts.find(p => p.is_mine)
    : posts.find(p => p.is_mine && p.category_id === activeTab);

  const visiblePosts = activeTab === 'all' ? posts : posts.filter(p => p.category_id === activeTab);
  const isApproved = submission?.status === 'approved';

  return (
    <div className="space-y-5">
      {/* Domain tabs */}
      {categories.length > 1 && (
        <div className="flex gap-1 overflow-x-auto pb-1 -mx-1 px-1">
          <button
            onClick={() => setActiveTab('all')}
            className={cn(
              'shrink-0 text-sm px-3 py-1.5 rounded-full transition-colors whitespace-nowrap',
              activeTab === 'all'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            )}
          >
            الكل ({posts.length})
          </button>
          {categories.map(cat => {
            const count = posts.filter(p => p.category_id === cat.id).length;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveTab(cat.id)}
                className={cn(
                  'shrink-0 text-sm px-3 py-1.5 rounded-full transition-colors whitespace-nowrap',
                  activeTab === cat.id
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80'
                )}
              >
                {cat.name_ar} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Approved banner */}
      {isApproved && (
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 dark:bg-green-950/30 px-4 py-2.5 text-sm text-green-700 dark:text-green-400">
          <CheckCircle className="h-4 w-4 shrink-0" />
          تمت مراجعة خريطتك واعتمادها
        </div>
      )}

      {/* Map form — show if no map in selected tab and not read-only */}
      {!readOnly && !myPostForTab && (
        <div className="rounded-xl border bg-card p-5 space-y-4">
          <h3 className="font-semibold">أنشئ خريطة معرفتك</h3>

          {categories.length > 0 && (
            <div className="space-y-1">
              <Label>المجال</Label>
              <Select
                value={categoryId}
                onValueChange={v => { setCategoryId(v); setActiveTab(Number(v)); }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="اختر المجال…" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map(cat => (
                    <SelectItem key={cat.id} value={String(cat.id)}>{cat.name_ar}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {MAP_FIELDS.map(([key, label]) => (
            <div key={key} className="space-y-1">
              <Label>{label}</Label>
              <Textarea
                rows={2}
                value={form[key] ?? ''}
                onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
                className="resize-none"
              />
            </div>
          ))}
          <Button onClick={submitMap} disabled={submitting} className="w-full">
            {submitting ? 'جارٍ الإرسال…' : 'إرسال الخريطة'}
          </Button>
        </div>
      )}

      {/* Already posted in this tab */}
      {!readOnly && myPostForTab && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-950/30 px-4 py-2.5 text-sm text-blue-700 dark:text-blue-400">
          <CheckCircle className="h-4 w-4 shrink-0" />
          لديك خريطة في هذا المجال — بإمكانك إنشاء خريطة في مجال آخر
        </div>
      )}

      {/* Maps list */}
      <div className="space-y-3">
        <h3 className="font-semibold text-sm text-muted-foreground">
          خرائط المعرفة ({visiblePosts.length})
        </h3>
        {loadingPosts && <p className="text-center text-muted-foreground text-sm py-4">جارٍ التحميل…</p>}
        {!loadingPosts && visiblePosts.length === 0 && (
          <p className="text-center text-muted-foreground text-sm py-6">
            {activeTab === 'all' ? 'لا توجد خرائط بعد' : 'لا توجد خرائط في هذا المجال بعد'}
          </p>
        )}
        {visiblePosts.map(post => (
          <MapCard key={post.id} post={post} onReact={handleReact} onCommentAdded={loadPosts} />
        ))}
      </div>
    </div>
  );
}
