/**
 * "Projects Exceed Estimated Hours" dashboard section.
 *
 * Shared by the admin dashboard (data from the analytics overview) and
 * the manager dashboard (data from the scoped
 * `/dashboard/projects-over-estimate` endpoint). Lists every project
 * whose total logged hours have passed its estimate, ordered by the
 * worst overrun first, each linking to the project detail page.
 *
 * Pagination is intentionally omitted: this is an aggregation summary
 * (bounded by the number of over-budget projects, which is small in
 * practice) — the same exemption CLAUDE.md grants dashboard KPIs. A hard
 * `MAX_VISIBLE` cap keeps the card from ever rendering an unbounded list,
 * surfacing the remainder as a "+N more" link to the full projects table.
 */

import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { budgetLabel } from '@/utils/projectBudgetLabels';
import type { ProjectOverEstimate } from '@/types/project';

const MAX_VISIBLE = 8;

const fmtHours = (n: number) => `${n.toFixed(1)}${budgetLabel('hoursShort')}`;

export function ProjectsOverEstimateCard({
  items,
  isLoading = false,
  isError = false,
  onRetry,
}: {
  items: ProjectOverEstimate[];
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
}) {
  const visible = items.slice(0, MAX_VISIBLE);
  const remainder = items.length - visible.length;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-2">
          <div className="rounded-md bg-destructive/10 p-1.5">
            <AlertTriangle className="h-4 w-4 text-destructive" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-base">{budgetLabel('overBudgetTitle')}</CardTitle>
            <p className="text-xs text-muted-foreground">{budgetLabel('overBudgetSubtitle')}</p>
          </div>
        </div>
        {!isLoading && !isError && items.length > 0 && (
          <Badge variant="destructive" className="flex-shrink-0">
            {items.length}
          </Badge>
        )}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <p className="text-sm text-muted-foreground">{budgetLabel('loadError')}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="text-xs font-medium text-primary underline underline-offset-2"
              >
                Try again
              </button>
            )}
          </div>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {budgetLabel('noneOverBudget')}
          </p>
        ) : (
          <>
            <ul className="divide-y divide-border">
              {visible.map(project => (
                <li key={project.id}>
                  <Link
                    to={`/admin/projects/${project.id}`}
                    className="-mx-3 flex items-center justify-between gap-3 rounded px-3 py-3 transition-colors hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{project.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {project.code}
                        {project.manager ? ` · ${project.manager.display_name}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-shrink-0 flex-col items-end gap-1">
                      <Badge variant="destructive" className="whitespace-nowrap">
                        {budgetLabel('overBy')} {fmtHours(project.over_by)}
                      </Badge>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {fmtHours(project.actual_hours)} / {fmtHours(project.estimated_hours)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            {remainder > 0 && (
              <Link
                to="/admin/projects"
                className="mt-2 block text-center text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                + {remainder} more
              </Link>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
