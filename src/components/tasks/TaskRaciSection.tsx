import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { RACI_ROLE_LABELS, type TaskAssignment, type TaskRaciRole } from '@/types/task';
import type { Employee } from '@/types/employee';
import { employeeDisplayName } from './raci';

interface TaskRaciSectionProps {
  assignments: Omit<TaskAssignment, 'id'>[];
  projectMembers: Employee[];
  onChange: (assignments: Omit<TaskAssignment, 'id'>[]) => void;
  readOnly?: boolean;
  requiredRoles?: TaskRaciRole[];
}

const RACI_ROLES: TaskRaciRole[] = ['responsible', 'accountable', 'consulted', 'informed'];

export function TaskRaciSection({
  assignments,
  projectMembers,
  onChange,
  readOnly = false,
  requiredRoles = [],
}: TaskRaciSectionProps) {
  const [newEmployeeId, setNewEmployeeId] = useState('');
  const [newRole, setNewRole] = useState<TaskRaciRole>('responsible');

  function addAssignment() {
    if (!newEmployeeId) return;
    const isDupe = assignments.some(
      (a) => a.employee_id === newEmployeeId && a.raci_role === newRole,
    );
    if (isDupe) return;
    onChange([...assignments, { employee_id: newEmployeeId, raci_role: newRole }]);
    setNewEmployeeId('');
  }

  function removeAssignment(employeeId: string, role: TaskRaciRole) {
    onChange(assignments.filter((a) => !(a.employee_id === employeeId && a.raci_role === role)));
  }

  const grouped = RACI_ROLES.reduce<Record<TaskRaciRole, typeof assignments>>(
    (acc, role) => {
      acc[role] = assignments.filter((a) => a.raci_role === role);
      return acc;
    },
    { responsible: [], accountable: [], consulted: [], informed: [] },
  );

  return (
    <div className="space-y-4">
      {RACI_ROLES.map((role) => (
        <div key={role}>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
            {RACI_ROLE_LABELS[role]}
            {requiredRoles.includes(role) ? ' *' : ''}
          </p>
          <div className="flex flex-wrap gap-2 min-h-[28px]">
            {grouped[role].length === 0 ? (
              <span className="text-xs text-muted-foreground italic">
                {requiredRoles.includes(role) ? 'Missing required assignment' : 'None'}
              </span>
            ) : (
              grouped[role].map((a) => {
                // Prefer the name embedded on the assignment payload (always
                // present from the API). The projectMembers lookup is only a
                // fallback for in-progress edits where the new assignment has
                // no embedded employee yet; the raw UUID is a last-ditch guard.
                const emp = projectMembers.find((e) => e.id === a.employee_id);
                const displayName = a.employee
                  ? employeeDisplayName(a.employee)
                  : emp
                    ? employeeDisplayName(emp)
                    : 'Unknown employee';
                const avatarUrl = a.employee?.avatar_url ?? undefined;
                return (
                  <Badge key={`${a.employee_id}-${a.raci_role}`} variant="secondary" className="gap-1">
                    {avatarUrl && (
                      <Avatar className="h-4 w-4">
                        <AvatarImage src={avatarUrl} alt={displayName} />
                        <AvatarFallback className="text-[8px]">
                          {displayName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    {displayName}
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => removeAssignment(a.employee_id, a.raci_role)}
                        className="ml-1 hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </Badge>
                );
              })
            )}
          </div>
        </div>
      ))}

      {!readOnly && (
        <div className="flex gap-2 flex-wrap pt-2 border-t">
          <Select value={newEmployeeId} onValueChange={setNewEmployeeId}>
            <SelectTrigger className="h-8 w-[200px] text-sm">
              <SelectValue placeholder="Select employee..." />
            </SelectTrigger>
            <SelectContent>
              {projectMembers.map((emp) => (
                <SelectItem key={emp.id} value={emp.id}>
                  {emp.display_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={newRole} onValueChange={(v) => setNewRole(v as TaskRaciRole)}>
            <SelectTrigger className="h-8 w-[140px] text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RACI_ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {RACI_ROLE_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button type="button" size="sm" variant="outline" className="h-8" onClick={addAssignment} disabled={!newEmployeeId}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Add
          </Button>
        </div>
      )}
    </div>
  );
}
