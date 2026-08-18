import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pencil, X, Check, Info } from 'lucide-react';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';

interface Student { id: number; name: string; email: string }
interface RubricEntry { label: string; description: string }
interface Activity {
  id: number;
  title_ar: string;
  title_en?: string;
  station: number;
  duration_minutes: number;
  min_score: number;
  max_score: number;
  rubric_json: Record<string, RubricEntry>;
}
interface Grade {
  id: number;
  activity_id: number;
  score: number;
  notes?: string;
}

function RubricPopover({ rubric }: { rubric: Record<string, RubricEntry> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <Button size="icon" variant="ghost" type="button" onClick={() => setOpen(!open)}>
        <Info className="h-3 w-3" />
      </Button>
      {open && (
        <div className="absolute z-10 left-0 top-8 w-64 rounded-lg border bg-popover p-3 shadow-md text-sm">
          {Object.entries(rubric).map(([score, entry]) => (
            <div key={score} className="mb-2 last:mb-0">
              <span className="font-semibold">{score} — {entry.label}</span>
              <p className="text-xs text-muted-foreground pt-2mt-0.5">{entry.description}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface GradeRowProps {
  activity: Activity;
  grade?: Grade;
  studentId: number;
  onSaved: () => void;
}

function GradeRow({ activity, grade, studentId, onSaved }: GradeRowProps) {
  const [editing, setEditing] = useState(false);
  const [score, setScore] = useState<number>(grade?.score ?? activity.min_score);
  const [notes, setNotes] = useState<string>(grade?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    setScore(grade?.score ?? activity.min_score);
    setNotes(grade?.notes ?? '');
    setEditing(true);
  };

  const submit = async () => {
    if (score < activity.min_score || score > activity.max_score) {
      toast.error(`يجب أن تكون الدرجة بين ${activity.min_score} و ${activity.max_score}`);
      return;
    }
    setSaving(true);
    try {
      if (grade) {
        await teacherApi.grades.update(grade.id, { score, notes });
      } else {
        await teacherApi.grades.submit({
          student_id: studentId, activity_id: activity.id, score, notes,
        });
      }
      toast.success('تم حفظ الدرجة');
      setEditing(false);
      onSaved();
    } catch (err) {
      console.error(err);
      toast.error('فشل حفظ الدرجة');
    } finally { setSaving(false); }
  };

  const scoreColor = !grade ? '' :
    grade.score === 10 ? 'text-green-600' :
    grade.score === 9 ? 'text-yellow-600' : 'text-orange-600';

  return (
    <tr className="border-t hover:bg-muted/30 transition-colors">
      <td className="px-4 py-3">
        <div className="flex items-center gap-1">
          {activity.title_en ?? activity.title_ar}
          <RubricPopover rubric={activity.rubric_json} />
        </div>
        <div className="text-xs text-muted-foreground pt-2">{activity.duration_minutes} min</div>
      </td>
      <td className="px-4 py-3">
        {editing ? (
          <div className="flex items-end gap-2">
            <div className="w-20">
              <Input type="number" min={activity.min_score} max={activity.max_score}
                value={score} onChange={(e) => setScore(Number(e.target.value))} />
            </div>
            <div className="flex-1">
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" />
            </div>
            <Button size="sm" onClick={submit} disabled={saving}>
              <Check className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {grade ? (
              <>
                <Badge variant="outline" className={scoreColor}>{grade.score}</Badge>
                {grade.notes && <span className="text-xs text-muted-foreground pt-2">{grade.notes}</span>}
              </>
            ) : (
              <span className="text-xs text-muted-foreground pt-2">Not graded</span>
            )}
            <Button size="icon" variant="ghost" onClick={startEdit}>
              <Pencil className="h-3 w-3" />
            </Button>
          </div>
        )}
      </td>
    </tr>
  );
}

export default function TeacherJourneyPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedStudentId = searchParams.get('student')
    ? Number(searchParams.get('student'))
    : null;

  const [students, setStudents] = useState<Student[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);

  useEffect(() => {
    teacherApi.students.list({ per_page: 500 })
      .then((r) => setStudents((((r.data as { data: Student[] }).data) ?? [])))
      .catch((e) => console.error(e));
    teacherApi.activities.list()
      .then((r) => setActivities((((r.data as { data: Activity[] }).data) ?? [])))
      .catch((e) => console.error(e));
  }, []);

  const loadGrades = useCallback(async () => {
    if (selectedStudentId === null) return;
    try {
      const res = await teacherApi.students.grades(selectedStudentId);
      const payload = res.data as { data: Grade[] };
      setGrades(payload.data ?? []);
    } catch (err) {
      console.error(err);
    }
  }, [selectedStudentId]);

  useEffect(() => { loadGrades(); }, [loadGrades]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId);
  const stations = [1, 2, 3];

  return (
    <TeacherLayout title="Journey">
      <div className="space-y-6">
        <div className="max-w-xs">
          <Select
            value={selectedStudentId ? String(selectedStudentId) : ''}
            onValueChange={(v) => setSearchParams({ student: v })}
          >
            <SelectTrigger><SelectValue placeholder="Select student" /></SelectTrigger>
            <SelectContent>
              {students.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {selectedStudent && (
          <p className="text-sm text-muted-foreground">
            {selectedStudent.name} — {selectedStudent.email}
          </p>
        )}

        {selectedStudentId && stations.map((station) => {
          const stationActs = activities.filter((a) => a.station === station);
          return (
            <div key={station} className="space-y-2">
              <h2 className="text-lg font-semibold">Station {station}</h2>
              <div className="rounded-lg border overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="px-4 py-3 text-left font-medium text-muted-foreground">Activity</th>
                      <th className="px-4 py-3 text-left font-medium text-muted-foreground">Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stationActs.map((act) => (
                      <GradeRow
                        key={act.id}
                        activity={act}
                        grade={grades.find((g) => g.activity_id === act.id)}
                        studentId={selectedStudentId}
                        onSaved={loadGrades}
                      />
                    ))}
                    {stationActs.length === 0 && (
                      <tr><td colSpan={2} className="px-4 py-6 text-center text-muted-foreground">No activities</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}

        {!selectedStudentId && (
          <p className="py-12 text-center text-muted-foreground">Select a student to grade</p>
        )}
      </div>
    </TeacherLayout>
  );
}
