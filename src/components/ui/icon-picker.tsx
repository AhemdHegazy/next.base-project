import * as React from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

// Import common lucide-react icons
import * as LucideIcons from "lucide-react";

// List of available icons (common ones for onboarding)
const AVAILABLE_ICONS = [
  'Sparkles', 'Target', 'Users', 'Star', 'Heart', 'Rocket', 'Zap', 'Trophy',
  'Award', 'Gift', 'Crown', 'Gem', 'Diamond', 'Flame', 'Sun', 'Moon',
  'Lightbulb', 'Book', 'GraduationCap', 'Briefcase', 'MapPin', 'Globe',
  'Shield', 'CheckCircle', 'TrendingUp', 'BarChart', 'PieChart', 'Activity',
  'Bell', 'Mail', 'Phone', 'MessageCircle', 'Video', 'Camera', 'Image',
  'Music', 'Film', 'Gamepad2', 'Palette', 'Brush', 'PenTool', 'Scissors',
  'ShoppingBag', 'ShoppingCart', 'CreditCard', 'Wallet', 'Coins', 'DollarSign',
  'Calendar', 'Clock', 'Timer', 'AlarmClock', 'Stopwatch', 'Hourglass',
  'Home', 'Building', 'Building2', 'Map', 'Navigation', 'Compass', 'Flag',
  'Anchor', 'Ship', 'Plane', 'Car', 'Bike', 'Train', 'Bus', 'Taxi',
  'Coffee', 'Utensils', 'Wine', 'Beer', 'Cake', 'Cookie', 'Apple', 'Cherry',
  'TreePine', 'Flower', 'Leaf', 'Mountain', 'Cloud', 'Droplet', 'Wind',
  'Snowflake', 'Umbrella', 'Sunrise', 'Sunset', 'Stars',
] as const;

type IconName = typeof AVAILABLE_ICONS[number];

export interface IconPickerProps {
  value?: string | null;
  onChange?: (iconName: string | null) => void;
  className?: string;
}

export const IconPicker = React.forwardRef<HTMLButtonElement, IconPickerProps>(
  ({ value, onChange, className }, ref) => {
    const [open, setOpen] = React.useState(false);
    const [search, setSearch] = React.useState("");

    const filteredIcons = React.useMemo(() => {
      if (!search) return AVAILABLE_ICONS;
      const searchLower = search.toLowerCase();
      return AVAILABLE_ICONS.filter(icon => 
        icon.toLowerCase().includes(searchLower)
      );
    }, [search]);

    const SelectedIcon = value && AVAILABLE_ICONS.includes(value as IconName)
      ? (LucideIcons[value as keyof typeof LucideIcons] as React.ComponentType<{ className?: string }>)
      : null;

    const handleSelect = (iconName: string) => {
      onChange?.(iconName);
      setOpen(false);
      setSearch("");
    };

    const handleClear = () => {
      onChange?.(null);
    };

    return (
      <div className={cn("space-y-2", className)}>
        <div className="flex items-center gap-2">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button
                ref={ref}
                type="button"
                variant="outline"
                className="w-full justify-start"
              >
                {SelectedIcon ? (
                  <>
                    <SelectedIcon className="h-4 w-4 mr-2" />
                    {value}
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4 mr-2" />
                    Select Icon
                  </>
                )}
              </Button>
            </DialogTrigger>
            <DialogContent 
              className="max-w-2xl w-[calc(100vw-2rem)] sm:w-[90vw] md:w-[calc(100vw-4rem)] max-h-[85vh] flex flex-col p-0 gap-0"
            >
              <DialogHeader className="px-6 pt-6 pb-4">
                <DialogTitle>Select Icon</DialogTitle>
                <DialogDescription>
                  Choose an icon from the library
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 px-6 pb-6 flex flex-col flex-1 min-h-0">
                <div className="relative flex-shrink-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search icons..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-10"
                  />
                </div>
                <ScrollArea className="flex-1 min-h-[300px] max-h-[50vh]">
                  <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-2 p-2">
                    {filteredIcons.map((iconName) => {
                      const IconComponent = LucideIcons[iconName as keyof typeof LucideIcons] as React.ComponentType<{ className?: string }>;
                      if (!IconComponent) return null;
                      
                      const isSelected = value === iconName;
                      
                      return (
                        <button
                          key={iconName}
                          type="button"
                          onClick={() => handleSelect(iconName)}
                          className={cn(
                            "p-3 rounded-lg border transition-colors hover:bg-muted flex items-center justify-center",
                            isSelected && "bg-primary text-primary-foreground border-primary"
                          )}
                          title={iconName}
                        >
                          <IconComponent className="h-5 w-5" />
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              </div>
            </DialogContent>
          </Dialog>
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleClear}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
        {value && SelectedIcon && (
          <div className="p-4 rounded-lg border border-border bg-muted/50 flex items-center justify-center">
            <SelectedIcon className="h-16 w-16 text-primary" />
          </div>
        )}
      </div>
    );
  }
);
IconPicker.displayName = "IconPicker";
