import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './alert-dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './sheet';

function DeleteDialogHarness({
  dismissible = true,
  onConfirm = () => {},
}: {
  dismissible?: boolean;
  onConfirm?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<string | null>(null);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setTarget('task-1');
          setOpen(true);
        }}
      >
        Open delete
      </button>
      <span data-testid="delete-target">{target ?? 'none'}</span>
      <AlertDialog
        open={open}
        dismissible={dismissible}
        onOpenChange={nextOpen => {
          setOpen(nextOpen);
          if (!nextOpen) setTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete task?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirm}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function openOverlay() {
  const trigger = screen.getByRole('button', { name: 'Open delete' });
  trigger.focus();
  fireEvent.click(trigger);
  const overlay = document.querySelector('.z-modal');
  if (!overlay) throw new Error('Alert dialog overlay was not rendered');
  return overlay;
}

describe('overlay layer ordering', () => {
  it('renders alert dialogs above side sheets', () => {
    render(
      <>
        <Sheet open>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Task details</SheetTitle>
              <SheetDescription>Task side sheet</SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
        <AlertDialog open>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete task?</AlertDialogTitle>
              <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>,
    );

    expect(document.querySelector('.z-sheet')).not.toBeNull();
    expect(document.querySelector('.z-modal')).not.toBeNull();
    expect(document.querySelector('.z-modal .pointer-events-auto')).not.toBeNull();
  });

  it('closes alert dialogs when clicking the overlay without confirming', async () => {
    const onConfirm = vi.fn();
    render(<DeleteDialogHarness onConfirm={onConfirm} />);

    const trigger = screen.getByRole('button', { name: 'Open delete' });
    const overlay = openOverlay();

    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByTestId('delete-target').textContent).toBe('task-1');

    fireEvent.pointerDown(overlay);

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByTestId('delete-target').textContent).toBe('none');
    expect(onConfirm).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps the alert dialog open when clicking inside the popup', () => {
    render(<DeleteDialogHarness />);
    openOverlay();

    fireEvent.pointerDown(screen.getByRole('alertdialog'));

    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByTestId('delete-target').textContent).toBe('task-1');
  });

  it('closes alert dialogs on Escape before the request is pending', async () => {
    render(<DeleteDialogHarness />);
    openOverlay();

    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByTestId('delete-target').textContent).toBe('none');
  });

  it('does not dismiss alert dialogs while dismissal is disabled', () => {
    render(<DeleteDialogHarness dismissible={false} />);
    const overlay = openOverlay();

    fireEvent.pointerDown(overlay);
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });

    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByTestId('delete-target').textContent).toBe('task-1');
  });

  it('closes a dialog above a side sheet without closing the sheet', async () => {
    function NestedOverlayHarness() {
      const [sheetOpen, setSheetOpen] = useState(true);
      const [dialogOpen, setDialogOpen] = useState(true);

      return (
        <>
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Task details</SheetTitle>
                <SheetDescription>Task side sheet</SheetDescription>
              </SheetHeader>
            </SheetContent>
          </Sheet>
          <AlertDialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete task?</AlertDialogTitle>
                <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction>Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      );
    }

    render(<NestedOverlayHarness />);
    const overlay = document.querySelectorAll('.z-modal')[0];
    fireEvent.pointerDown(overlay);

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Task details' })).toBeTruthy();
  });
});
