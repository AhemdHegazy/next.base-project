/**
 * Standalone theme toggle button.
 *
 * Placed in the header bar next to the user avatar in both layouts.
 * Clicking the Sun/Moon icon opens a dropdown with mode (Light / Dark /
 * System) and accent color (6 presets) options.
 */

import { Check, Monitor, Moon, Palette, Sun } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTheme, type AccentColor, type ThemeMode } from '@/contexts/ThemeContext';

const MODE_OPTIONS: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

const ACCENT_OPTIONS: { value: AccentColor; label: string; swatch: string }[] = [
  { value: 'teal', label: 'Teal', swatch: '#42637a' },
  { value: 'blue', label: 'Blue', swatch: '#2563eb' },
  { value: 'brown', label: 'Brown', swatch: '#6a4c3d' },
  { value: 'green', label: 'Green', swatch: '#16a34a' },
  { value: 'amber', label: 'Amber', swatch: '#d97706' },
  { value: 'rose', label: 'Rose', swatch: '#e11d48' },
];

export function ThemeSwitcher() {
  const { mode, accent, resolvedMode, setMode, setAccent } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label="Toggle theme"
        >
          {resolvedMode === 'dark' ? (
            <Moon className="h-4 w-4" />
          ) : (
            <Sun className="h-4 w-4" />
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Mode
        </DropdownMenuLabel>

        {MODE_OPTIONS.map(opt => (
          <DropdownMenuItem
            key={opt.value}
            onClick={() => setMode(opt.value)}
            className="gap-2"
          >
            <opt.icon className="h-4 w-4" />
            {opt.label}
            {mode === opt.value && <Check className="ml-auto h-3.5 w-3.5 text-primary" />}
          </DropdownMenuItem>
        ))}

        <DropdownMenuSeparator />

        <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Accent
        </DropdownMenuLabel>

        {ACCENT_OPTIONS.map(opt => (
          <DropdownMenuItem
            key={opt.value}
            onClick={() => setAccent(opt.value)}
            className="gap-2"
          >
            <span
              className="h-3 w-3 flex-shrink-0 rounded-full border border-border"
              style={{ backgroundColor: opt.swatch }}
              aria-hidden="true"
            />
            {opt.label}
            {accent === opt.value && <Check className="ml-auto h-3.5 w-3.5 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
