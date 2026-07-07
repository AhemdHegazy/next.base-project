import { useCallback, useEffect, useState } from 'react';
import { UserMinus, UserPlus, ChevronDown, ChevronUp } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';

interface Student { id: number; name: string; email: string }
interface Teacher {
  id: number;
  name: string;
  email: string;
  students_count: number;
  students: Student[];
}

export default function AdminAssignmentsPage() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [unassigned, setUnassigned] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [selected, setSelected] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, sRes] = await Promise.all([
        adminApi.assignments.list(),
        adminApi.users.list({ role: 'student', unassigned: 1, per_page: 500 }),
      ]);
      const tPayload = tRes.data as { data: Teacher[] };
      const sPayload = sRes.data as { data: Student[] };
      setTeachers((tPayload.data ?? []).map((t) => ({ ...t, students: t.students ?? [] })));
      setUnassigned(sPayload.data ?? []);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المهام');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const assign = async (teacherId: number) => {
    const studentIdStr = selected[teacherId];
    if (!studentIdStr) return;
    setBusy(true);
    try {
      await adminApi.assignments.assign({
        teacher_id: teacherId,
        student_id: Number(studentIdStr),
      });
      toast.success('تم تعيين الطالب');
      setSelected((prev) => ({ ...prev, [teacherId]: '' }));
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل تعيين الطالب');
    } finally { setBusy(false); }
  };

  const unassign = async (studentId: number) => {
    setBusy(true);
    try {
      await adminApi.assignments.unassign(studentId);
      toast.success('تم إلغاء تعيين الطالب');
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل إلغاء التعيين');
    } finally { setBusy(false); }
  };

  return (
    <AdminLayout title="المهام">
      <div className="space-y-4">
        {loading ? (
          <div className="py-12 text-center text-muted-foreground">جارٍ التحميل...</div>
        ) : teachers.length === 0 ? (
          <p className="py-12 text-center text-muted-foreground">لا يوجد ميسرون</p>
        ) : (
          <div className="space-y-2">
            {teachers.map((teacher, idx) => (
              <div key={teacher.id} className="rounded-lg border overflow-hidden admin-card-in" style={{ animationDelay: `${idx * 50}ms` }}>
                <div
                  className="flex items-center justify-between px-4 py-3 bg-muted/30 cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => setExpanded(expanded === teacher.id ? null : teacher.id)}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-medium">{teacher.name}</span>
                    <span className="text-sm text-muted-foreground">{teacher.email}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant={teacher.students_count >= 100 ? 'destructive' : 'default'}>
                      {teacher.students_count} / 100
                    </Badge>
                    {expanded === teacher.id
                      ? <ChevronUp className="h-4 w-4" />
                      : <ChevronDown className="h-4 w-4" />}
                  </div>
                </div>

                {expanded === teacher.id && (
                  <div className="p-4 space-y-4">
                    {teacher.students_count < 100 && unassigned.length > 0 && (
                      <div className="flex gap-2 items-center">
                        <Select
                          value={selected[teacher.id] ?? ''}
                          onValueChange={(v) => setSelected((prev) => ({ ...prev, [teacher.id]: v }))}
                        >
                          <SelectTrigger className="flex-1">
                            <SelectValue placeholder="اختر طالبًا" />
                          </SelectTrigger>
                          <SelectContent>
                            {unassigned.map((s) => (
                              <SelectItem key={s.id} value={String(s.id)}>
                                {s.name} — {s.email}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          size="sm"
                          disabled={!selected[teacher.id] || busy}
                          onClick={() => assign(teacher.id)}
                        >
                          <UserPlus className="h-4 w-4 mr-1" /> إضافة
                        </Button>
                      </div>
                    )}

                    {teacher.students.length === 0 ? (
                      <p className="text-sm text-muted-foreground">لم يتم تعيين طلاب</p>
                    ) : (
                      <div className="rounded border divide-y">
                        {teacher.students.map((s) => (
                          <div key={s.id} className="flex items-center justify-between px-3 py-2 text-sm">
                            <span>{s.name}</span>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => unassign(s.id)}
                              disabled={busy}
                            >
                              <UserMinus className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
