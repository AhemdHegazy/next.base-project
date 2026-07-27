import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Clock, PowerOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Landing page that `<FeatureRoute>` redirects to when a user tries to
 * visit a module that isn't available — either turned off by an
 * administrator, or not yet shipped (`?soon=1`, a build-time kill switch).
 *
 * Shows the flag key and a back link. Intentionally minimal — this
 * is a "soft 404", not an error page.
 */
export default function DisabledModulePage() {
  const [params] = useSearchParams();
  const flag = params.get('flag') ?? 'this module';
  const from = params.get('from');
  const comingSoon = params.get('soon') === '1';

  // Pretty-print the snake_case flag key for the message.
  const prettyFlag = flag.replace(/_/g, ' ');

  const Icon = comingSoon ? Clock : PowerOff;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/30 p-6 text-center">
      <div className="mx-auto flex max-w-md flex-col items-center gap-6">
        <div className="rounded-full bg-muted p-4">
          <Icon className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-display font-semibold text-foreground">
            {comingSoon ? 'Coming soon' : 'This module is currently disabled'}
          </h1>
          <p className="text-muted-foreground">
            <span className="font-medium text-foreground capitalize">{prettyFlag}</span>{' '}
            {comingSoon
              ? "isn't available yet — we're still putting it together. Check back soon."
              : "has been turned off by an administrator. Existing data is preserved — the page will return once it's re-enabled."}
          </p>
          {from && (
            <p className="text-xs text-muted-foreground">
              Tried to open <code className="rounded bg-muted px-1 py-0.5">{from}</code>
            </p>
          )}
        </div>

        <Button asChild variant="outline" size="lg">
          <Link to="/">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to dashboard
          </Link>
        </Button>
      </div>
    </div>
  );
}
