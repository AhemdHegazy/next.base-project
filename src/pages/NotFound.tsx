import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { ArrowLeft, Compass, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * 404 — route not found.
 *
 * Matches the app's design language (brand tokens, font-display,
 * shadcn Button, lucide icons). Offers two clear exits: go back, or
 * return to the dashboard.
 */
const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    console.error('404 Error: User attempted to access non-existent route:', location.pathname);
  }, [location.pathname]);

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-muted/30 p-6 text-center">
      {/* Soft decorative backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <div className="absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute bottom-10 right-10 h-56 w-56 rounded-full bg-accent/10 blur-3xl" />
      </div>

      <div className="mx-auto flex max-w-md flex-col items-center gap-6">
        <div className="rounded-full border border-border bg-card p-4 shadow-sm">
          <Compass className="h-8 w-8 text-primary" aria-hidden="true" />
        </div>

        <div className="space-y-3">
          <p className="bg-gradient-to-b from-foreground to-muted-foreground/60 bg-clip-text text-7xl font-display font-bold leading-none tracking-tight text-transparent sm:text-8xl">
            404
          </p>
          <h1 className="text-xl font-display font-semibold text-foreground sm:text-2xl">
            This page took a wrong turn
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            We couldn&apos;t find the page you were looking for. It may have been moved,
            renamed, or never existed.
          </p>
          <p className="text-xs text-muted-foreground">
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono">{location.pathname}</code>
          </p>
        </div>

        <div className="flex flex-col items-center gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link to="/">
              <Home className="mr-2 h-4 w-4" />
              Back to dashboard
            </Link>
          </Button>
          <Button variant="outline" size="lg" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Go back
          </Button>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
