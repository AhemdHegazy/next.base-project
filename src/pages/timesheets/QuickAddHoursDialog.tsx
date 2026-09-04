/**
 * Quick Add Hours Dialog — lets engineers add hours for any day
 * without opening the full grid. Triggered from the "Add hours"
 * button on the MyTimesheets page.
 *
 * Flow: createOrGetTimesheet → getTimesheet → merge entry → bulkSaveEntries.
 */

import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

import { Button } from '@/components/ui/button';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DurationPair } from '@/components/ui/duration-pair';

import { useMyAssignedProjects } from '@/hooks/useTimesheets';
import { useActiveNonBillableCategories } from '@/hooks/useNonBillableCategories';
import {
  bulkSaveEntries,
  createOrGetTimesheet,
  getTimesheet,
} from '@/services/timesheetsGateway';
import type { NonBillableCategory } from '@/types/timesheet';
import { formatDuration } from '@/utils/duration';
import { entriesToBulkRows, mergeNewEntry, openRows } from './timesheetUtils';

type EntryType = 'project' | 'non_billable';

interface QuickAddHoursDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  /** Pre-fill the date picker (e.g. when clicking a calendar day). */
  initialDate?: Date;
}

export function QuickAddHoursDialog({
  open,
  onOpenChange,
  onSuccess,
  initialDate,
}: QuickAddHoursDialogProps) {
  const queryClient = useQueryClient();
  const { data: assignedProjects = [] } = useMyAssignedProjects();
  const { data: nbCategoriesData } = useActiveNonBillableCategories();
  const nbCategories = nbCategoriesData?.data ?? [];

  const [selectedDate, setSelectedDate] = useState<Date>(initialDate ?? new Date());
  const [entryType, setEntryType] = useState<EntryType>('project');
  const [projectId, setProjectId] = useState('');
  const [nbCategory, setNbCategory] = useState('');
  const [hoursDecimal, setHoursDecimal] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Sync date when initialDate changes (e.g. calendar day click)
  useEffect(() => {
    if (initialDate) setSelectedDate(initialDate);
  }, [initialDate]);

  const reset = () => {
    setSelectedDate(new Date());
    setEntryType('project');
    setProjectId('');
    setNbCategory('');
    setHoursDecimal(0);
    setNotes('');
  };

  const handleTypeChange = (value: EntryType) => {
    setEntryType(value);
    setProjectId('');
    setNbCategory('');
  };

  const handleSubmit = async () => {
    const selectedProjectId = entryType === 'project' ? projectId : null;
    const selectedCategory = entryType === 'non_billable' ? (nbCategory as NonBillableCategory) : null;

    if ((!selectedProjectId && !selectedCategory) || hoursDecimal <= 0) return;

    const parsedHours = hoursDecimal;
    if (parsedHours <= 0 || parsedHours > 24) {
      toast.error('Hours must be between 1 minute and 24 hours.');
      return;
    }

    const workDate = format(selectedDate, 'yyyy-MM-dd');

    setSaving(true);
    try {
      // 1. Get or create the sheet that OWNS this day.
      //
      // Post the day itself, not its Sunday: a sheet is a week clipped to a
      // calendar month, so 3 Sep belongs to the 1–5 Sep sheet while its Sunday
      // (30 Aug) belongs to a different one entirely. The server does the
      // clamping, so this stays correct even if the client's idea of the
      // segment ever drifts.
      const timesheet = await createOrGetTimesheet({ week_start_date: workDate });

      // 2. Fetch current entries (need full picture for wipe-and-replace)
      const full = await getTimesheet(timesheet.id);

      // The day itself has to still be open. Partial submit means a sheet can
      // be locked up to a cut-off while the rest stays editable, and this
      // date was picked before we knew which sheet it lands in.
      if (workDate < full.open_from) {
        toast.error(
          full.approved_through && workDate <= full.approved_through
            ? `${format(selectedDate, 'd MMM')} is already approved. Ask your manager to reopen it.`
            : `${format(selectedDate, 'd MMM')} is submitted and waiting on your manager.`,
        );
        return;
      }

      // Only the open range round-trips: the server refuses rows on locked
      // days, which would fail the whole save.
      const existingRows = openRows(entriesToBulkRows(full.entries ?? []), full.open_from);

      // 3. Merge the new entry
      const merged = mergeNewEntry(existingRows, {
        project_id: selectedProjectId,
        non_billable_category: selectedCategory,
        work_date: workDate,
        hours: parsedHours,
        notes: notes.trim() || null,
      });

      // 4. Save
      await bulkSaveEntries(timesheet.id, merged);

      // Invalidate every timesheet query (list + calendar both live under the
      // ['timesheets'] key with different params) so whichever view is open
      // refreshes immediately — no manual page reload needed.
      await queryClient.invalidateQueries({ queryKey: ['timesheets'] });
      queryClient.invalidateQueries({ queryKey: ['my-assigned-projects'] });

      toast.success(`Added ${formatDuration(parsedHours)} on ${format(selectedDate, 'EEE, d MMM')}.`);
      reset();
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add hours.');
    } finally {
      setSaving(false);
    }
  };

  const hasSelection = entryType === 'project' ? !!projectId : !!nbCategory;
  const isValid = hasSelection && hoursDecimal > 0;

  const projectOptions = useMemo(
    () =>
      assignedProjects.map(project => ({
        value: project.id,
        label: `${project.name} — ${project.code}`,
        keywords: project.code,
      })),
    [assignedProjects],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={val => {
        if (!val) reset();
        onOpenChange(val);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add hours</DialogTitle>
          <DialogDescription>
            Quickly log hours without opening the full grid.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Date picker */}
          <div className="space-y-2">
            <Label>Date</Label>
            <DatePickerInput
              value={selectedDate}
              onChange={date => { if (date) setSelectedDate(date); }}
              maxDate={new Date()}
              placeholder="Pick a date"
            />
          </div>

          {/* Type toggle: Project vs Non-billable */}
          <div className="space-y-3">
            <Label>Type</Label>
            <RadioGroup
              value={entryType}
              onValueChange={v => handleTypeChange(v as EntryType)}
              className="flex gap-4"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="project" id="type-project" />
                <Label htmlFor="type-project" className="font-normal cursor-pointer">
                  Project
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="non_billable" id="type-non-billable" />
                <Label htmlFor="type-non-billable" className="font-normal cursor-pointer">
                  Non-billable
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Project dropdown */}
          {entryType === 'project' && (
            <div className="space-y-2">
              <Label htmlFor="quick-add-project">Project</Label>
              <SearchableSelect
                id="quick-add-project"
                options={projectOptions}
                value={projectId}
                onChange={setProjectId}
                placeholder="Choose a project"
                searchPlaceholder="Search projects…"
                emptyText={
                  assignedProjects.length === 0
                    ? 'No projects assigned to you.'
                    : 'No projects found.'
                }
                aria-label="Project"
                modal
                contentClassName="z-[200]"
              />
            </div>
          )}

          {/* Non-billable category dropdown */}
          {entryType === 'non_billable' && (
            <div className="space-y-2">
              <Label htmlFor="quick-add-category">Category</Label>
              <Select value={nbCategory} onValueChange={setNbCategory}>
                <SelectTrigger id="quick-add-category">
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent className="z-[200] max-h-72">
                  {nbCategories.map(cat => (
                    <SelectItem key={cat.key} value={cat.key}>
                      {cat.name_en}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Hours + minutes */}
          <div className="space-y-2">
            <Label htmlFor="quick-add-hours">Duration</Label>
            <DurationPair
              id="quick-add-hours"
              value={hoursDecimal}
              onChange={setHoursDecimal}
            />
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label htmlFor="quick-add-notes">
              Description <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <Textarea
              dir="auto"
              id="quick-add-notes"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="What did you work on?"
              rows={3}
              maxLength={1000}
              className="text-sm"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!isValid || saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {saving ? 'Saving...' : 'Add hours'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
