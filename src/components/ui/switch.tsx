import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";

import { cn } from "@/lib/utils";

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors data-[state=checked]:bg-primary data-[state=unchecked]:bg-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        // Positioned with margin-inline-start rather than translate-x. Tailwind's
        // ltr:/rtl: variants compile to ancestor selectors of equal specificity
        // (`:where([dir=ltr] *)` / `:where([dir=rtl] *)`), so a <Switch dir="ltr">
        // nested in the RTL document matched BOTH and the later rtl: rule shoved the
        // thumb out of the track. A logical property resolves against this element's
        // own direction, so it works whether the root inherits rtl or overrides to ltr.
        // Travel is 20px: track is w-11 minus border-2 both sides (40px), thumb is 20px.
        "pointer-events-none block h-5 w-5 rounded-full bg-background shadow-lg ring-0 transition-[margin] duration-200 ms-0 data-[state=checked]:ms-5",
      )}
    />
  </SwitchPrimitives.Root>
));
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };
