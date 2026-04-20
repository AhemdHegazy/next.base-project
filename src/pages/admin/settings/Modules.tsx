/**
 * Admin → Settings → Modules
 *
 * Lists every feature flag with a switch. Toggling fires the admin
 * endpoint and invalidates both the bootstrap cache and the admin
 * cache, so the rest of the app reacts within one navigation.
 *
 * Core flags render the switch as disabled with a tooltip explaining
 * why — they cannot be turned off because the rest of the system
 * structurally depends on them.
 */

import { useMemo } from 'react';
import { AlertCircle, Lock } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useToast } from '@/hooks/use-toast';
import {
  useAdminFeatureFlags,
  useToggleFeatureFlag,
} from '@/hooks/useFeatureFlags';
import type { FeatureFlag } from '@/types/featureFlags';

export default function ModulesSettingsPage() {
  const { data: flags, isLoading, isError, refetch } = useAdminFeatureFlags();
  const toggleMutation = useToggleFeatureFlag();
  const { toast } = useToast();

  // Group by category so the page is scannable when more flags exist.
  const groupedFlags = useMemo(() => {
    if (!flags) return {};
    return flags.reduce<Record<string, FeatureFlag[]>>((acc, flag) => {
      acc[flag.category] ??= [];
      acc[flag.category].push(flag);
      return acc;
    }, {});
  }, [flags]);

  const handleToggle = (flag: FeatureFlag, nextEnabled: boolean) => {
    if (flag.is_core && !nextEnabled) {
      // Defensive — the switch should already be disabled, but block
      // any direct attempt to disable a core flag.
      toast({
        variant: 'destructive',
        title: 'Core module',
        description: `${flag.name} is required and cannot be disabled.`,
      });
      return;
    }

    toggleMutation.mutate(
      { key: flag.key, isEnabled: nextEnabled },
      {
        onSuccess: () => {
          toast({
            title: nextEnabled ? `${flag.name} enabled` : `${flag.name} disabled`,
            description: nextEnabled
              ? 'The module is now visible to all users with the right role.'
              : 'The module is hidden until you re-enable it. Existing data is preserved.',
          });
        },
        onError: error => {
          toast({
            variant: 'destructive',
            title: `Couldn't update ${flag.name}`,
            description: error instanceof Error ? error.message : 'Please try again.',
          });
        },
      },
    );
  };

  return (
    <AdminLayout title="Modules">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h2 className="text-lg font-medium text-foreground">Module on/off switches</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Turn entire ERP modules on or off without a redeploy. Changes take effect
            immediately — disabled modules disappear from the sidebar, their pages
            redirect to a "disabled" placeholder, and their API endpoints return
            <code className="mx-1 rounded bg-muted px-1 py-0.5 text-xs">503 FEATURE_DISABLED</code>.
            Existing data is always preserved.
          </p>
        </div>

        {isLoading && <ModulesSkeleton />}

        {isError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Couldn't load modules</AlertTitle>
            <AlertDescription>
              The feature flag service didn't respond. Check the backend logs and{' '}
              <button
                type="button"
                onClick={() => refetch()}
                className="underline underline-offset-2 hover:text-foreground"
              >
                try again
              </button>
              .
            </AlertDescription>
          </Alert>
        )}

        {flags && flags.length === 0 && (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>No modules registered</AlertTitle>
            <AlertDescription>
              Run <code className="rounded bg-muted px-1 py-0.5 text-xs">php artisan db:seed --class=FeatureFlagSeeder</code>{' '}
              on the backend to seed the module list.
            </AlertDescription>
          </Alert>
        )}

        {Object.entries(groupedFlags).map(([category, items]) => (
          <Card key={category}>
            <CardHeader>
              <CardTitle className="text-base capitalize">{category}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {items.map(flag => {
                const isDisabled = flag.is_core || toggleMutation.isPending;
                return (
                  <div
                    key={flag.id}
                    className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium text-foreground">{flag.name}</h3>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {flag.key}
                        </Badge>
                        {flag.is_core && (
                          <Badge variant="secondary" className="gap-1">
                            <Lock className="h-3 w-3" />
                            Required
                          </Badge>
                        )}
                      </div>
                      {flag.description && (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {flag.description}
                        </p>
                      )}
                    </div>

                    <TooltipProvider delayDuration={200}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          {/* Wrap in span so the tooltip still fires when the switch is disabled */}
                          <span className="shrink-0">
                            <Switch
                              checked={flag.is_enabled}
                              disabled={isDisabled}
                              onCheckedChange={next => handleToggle(flag, next)}
                              aria-label={`Toggle ${flag.name}`}
                            />
                          </span>
                        </TooltipTrigger>
                        {flag.is_core && (
                          <TooltipContent side="left">
                            Required — every other module depends on this one.
                          </TooltipContent>
                        )}
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}
      </div>
    </AdminLayout>
  );
}

function ModulesSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-24" />
      </CardHeader>
      <CardContent className="space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-start justify-between gap-4 py-2">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-72" />
            </div>
            <Skeleton className="h-6 w-11 rounded-full" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
