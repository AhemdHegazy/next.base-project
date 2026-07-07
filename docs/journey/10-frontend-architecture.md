# 10 — Frontend Architecture

> Previous: [09-passport-and-badge](09-passport-and-badge.md) | Next: [11-backend-architecture](11-backend-architecture.md)

---

## 1. Technology Baseline

| Concern | Choice | Notes |
|---------|--------|-------|
| Framework | React + TypeScript + Vite | Existing setup |
| UI components | shadcn/ui + Tailwind | Existing setup |
| Routing | React Router v6 | Existing setup |
| Data fetching | `laravelGet/Post/Put/Patch` (existing client) | No new lib |
| Toast | Sonner | Existing |
| Drag-and-drop | `@dnd-kit/sortable` | Preferred; already in ecosystem |
| RTL | `dir="rtl"` on containers | Arabic-first |
| PDF viewer | `react-pdf` or native `<iframe>` embed | For ورش التأهيل materials |

---

## 2. Route Map

### Student routes
```
/student/journey                            JourneyDashboard
/student/journey/stations/:station_id       StationView
/student/journey/steps/:step_id             StepView (router selects component)
/student/journey/passport                   PassportPage
```

### Teacher routes
```
/teacher/journey                            TeacherJourneyDashboard
/teacher/journey/approvals                  ApprovalQueue
/teacher/journey/attendance/:step_id        AttendanceRoster
/teacher/journey/students/:student_id       StudentProgressDetail
/teacher/journey/students/:sid/steps/:step_id  StepApprovalView
/teacher/journey/community/:step_id         CommunityOverview (group steps)
```

### Admin routes
```
/admin/journeys                             JourneyList
/admin/journeys/:id                         JourneyEditor (phases + stations tree)
/admin/journeys/:id/phases/:pid/stations/:sid/steps  StepList (drag-and-drop)
/admin/journeys/:id/preview                 JourneyPreview
```

---

## 3. Component Tree (conceptual)

### Student side

```
JourneyDashboard
├── JourneyHeader (title, progress bar, total points)
├── PhaseCard[] (one per phase)
│   └── StationCard[] (one per station, with lock state)
│       └── [click] → StationView

StationView
├── StationHeader (title, duration, progress ring)
└── StepCard[] (ordered)
    └── [click] → StepView

StepView (router switch on step.type)
├── AttendanceStep
├── ReflectionStep
├── GuidedReadingStep
│   └── DomainTab[] (one per category)
│       └── DomainTextarea
├── SkillPlanStep
├── CommunityForumStep → CommunityBoard
│   └── DomainTab[]
│       ├── TeacherGuidancePinned
│       ├── PostForm (if not yet posted)
│       └── PostCard[]
│           ├── ReactionBar
│           └── CommentThread
│               └── CommentCard[]
│                   └── ReplyCard[]
├── KnowledgeMapStep → KnowledgeMapBoard (same structure as Community)
├── CompassStep
│   └── SkillActionRow[] (auto-populated from pre-assessment)
├── AssessmentStep → redirects to existing AssessmentTake flow
└── PassportStep → PassportPage
```

### Teacher side

```
TeacherJourneyDashboard
├── PendingBadge (count)
├── StudentProgressTable
│   └── [row click] → StudentProgressDetail

ApprovalQueue
└── SubmissionRow[]
    └── [click] → StepApprovalView

StepApprovalView
├── StudentSubmissionReadOnly (renders same component as StepView but read-only)
├── GuidanceNoteTextarea
└── ApprovalDropdown + SaveButton

AttendanceRoster
└── AttendanceRow[] (student + حاضر/غائب radio)
    └── SaveAllButton

CommunityOverview
├── DomainTab[]
│   ├── EngagementTable (per student: posts, reactions, comments)
│   ├── BoardPreview (read-only PostCard list)
│   └── BulkApprovalDropdowns
└── NotifyInactiveButton
```

### Admin side

```
JourneyList
└── JourneyRow[]
    └── [click] → JourneyEditor

JourneyEditor
├── PhaseList (DndContext + SortableContext)
│   └── SortablePhaseItem[]
│       └── StationList (nested DndContext)
│           └── SortableStationItem[]
│               └── [click] → StepList (slide-over or child route)

StepList (DndContext)
└── SortableStepItem[]
    ├── StepTypeBadge
    ├── GradeDisplay
    └── [edit] → StepForm (Sheet/Dialog)

StepForm
├── CommonFields (title, type, order, is_primary, grades, criteria)
└── TypeConfigFields (dynamic — renders based on selected type)
```

---

## 4. Drag-and-Drop Implementation

Uses `@dnd-kit/sortable`:

```tsx
// StepList conceptual
<DndContext onDragEnd={handleDragEnd}>
  <SortableContext items={steps.map(s => s.id)} strategy={verticalListSortingStrategy}>
    {steps.map(step => <SortableStepItem key={step.id} step={step} />)}
  </SortableContext>
</DndContext>

// handleDragEnd
const handleDragEnd = ({ active, over }) => {
  if (!over || active.id === over.id) return;
  const reordered = arrayMove(steps, oldIndex, newIndex);
  setSteps(reordered);   // optimistic
  apiReorderSteps(reordered.map(s => s.id));  // persist
};
```

The same pattern applies to Phases (within a Journey) and Stations (within a Phase).

---

## 5. State Management

No global store. Per-page `useState` + `useCallback`, matching existing conventions.

Key hooks (new):
```
useJourneyProgress(studentId?)  → { phases, stations, steps, totalPoints, scorePct }
useStepSubmission(stepId)       → { submission, submit, loading }
useGroupBoard(stepId, categoryId) → { posts, addPost, reactions, comments }
useApprovalQueue(teacherId)     → { pending, approve, requestRevision }
useAttendanceRoster(stepId)     → { students, markAttendance, saveAll }
```

---

## 6. API Contract Summary

All endpoints follow the existing `laravelGet/Post/Put/Patch` pattern with `Authorization: Bearer {token}`.

```
GET  /student/journey                      → journey structure + student progress
GET  /student/journey/steps/:id/submission → student's StepSubmission for a step
POST /student/journey/steps/:id/submit     → create/update submission content
GET  /student/journey/steps/:id/board      → group boards for community/map steps

GET  /teacher/journey/queue                → pending submissions
GET  /teacher/journey/students             → all students' progress summary
POST /teacher/journey/submissions/:id/approve  → { tier: 'عادي'|'مؤثر', note: '...' }
POST /teacher/journey/submissions/:id/revise   → request revision
POST /teacher/journey/steps/:id/attendance     → bulk { attendances: [{student_id, present}] }

GET  /admin/journeys                       → list
POST /admin/journeys                       → create
PUT  /admin/journeys/:id/phases/reorder    → { ids: [1,2,3] }
PUT  /admin/stations/:id/steps/reorder     → { ids: [1,2,3] }
POST /admin/stations/:id/steps             → create step
PUT  /admin/steps/:id                      → update step
```
