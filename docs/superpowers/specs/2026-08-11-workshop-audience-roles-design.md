# Workshop audience roles (students / teachers)

## Decision summary

- Keep `is_published` as master switch.
- Add `visible_to_students` and `visible_to_teachers` booleans.
- Show item only when published **and** the viewer’s role flag is true.
- Existing rows: students=`true`, teachers=`false`.
- New creates: students on, teachers off.
- Teacher page `/teacher/workshops` reuses student browse UI under teacher layout.

## Data

Migration adds nullable booleans, then backfills, leaves columns nullable (project rule).

## APIs

- Admin accepts/returns both flags.
- Student list + file endpoints: `is_published && visible_to_students`.
- Teacher list + file endpoints: `is_published && visible_to_teachers`.

## UI

- Admin form: منشور checkbox + طلاب / معلمون checkboxes.
- Student `/workshops` unchanged (server filter).
- Teacher `/teacher/workshops` + sidebar nav item.
