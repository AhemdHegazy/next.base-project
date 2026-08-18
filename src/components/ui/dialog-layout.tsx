import * as React from "react";

type Slot = "header" | "footer" | "body";

function slotForChild(child: React.ReactElement): Slot {
  const props = child.props as Record<string, unknown>;
  if (props["data-dialog-header"] !== undefined) return "header";
  if (props["data-dialog-footer"] !== undefined) return "footer";
  return "body";
}

/**
 * Split dialog children into pinned header / scrolling body / pinned footer.
 * Avoids sticky footer overlapping inputs (which clipped bottom borders).
 */
export function partitionDialogChildren(children: React.ReactNode): {
  headers: React.ReactNode[];
  body: React.ReactNode[];
  footers: React.ReactNode[];
} {
  const headers: React.ReactNode[] = [];
  const body: React.ReactNode[] = [];
  const footers: React.ReactNode[] = [];

  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) {
      if (child != null && child !== false) body.push(child);
      return;
    }
    const slot = slotForChild(child);
    if (slot === "header") headers.push(child);
    else if (slot === "footer") footers.push(child);
    else body.push(child);
  });

  return { headers, body, footers };
}
