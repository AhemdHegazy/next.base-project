/**
 * The sidebar red count badge — the reviewer's "leave requests are waiting"
 * signal. Covers the three states that are easy to regress: the pill when
 * expanded, the dot when the rail is collapsed (no room for a pill), and
 * nothing at all at zero.
 */
import { render, screen } from '@testing-library/react';
import { CalendarCheck } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { TooltipProvider } from '@/components/ui/tooltip';

import { SidebarGroup, SidebarItem } from './SidebarPrimitives';

function renderItem(props: Partial<React.ComponentProps<typeof SidebarItem>>) {
  return render(
    <TooltipProvider>
      <SidebarItem icon={CalendarCheck} label="Approvals" {...props} />
    </TooltipProvider>,
  );
}

describe('SidebarItem count badge', () => {
  it('renders the count as a pill when expanded', () => {
    renderItem({ count: 3, countLabel: 'awaiting review' });
    expect(screen.getByText('3')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Approvals, 3 awaiting review' }),
    ).toBeTruthy();
  });

  it('caps the displayed number at 99+ but keeps the real count in the label', () => {
    renderItem({ count: 250, countLabel: 'awaiting review' });
    expect(screen.getByText('99+')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Approvals, 250 awaiting review' }),
    ).toBeTruthy();
  });

  it('renders nothing at zero, and leaves the label untouched', () => {
    renderItem({ count: 0 });
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.getByRole('button', { name: 'Approvals' })).toBeTruthy();
  });

  it('shows a dot instead of a pill when the rail is collapsed', () => {
    const { container } = renderItem({
      count: 3,
      collapsed: true,
      countLabel: 'awaiting review',
    });
    // No room for a number in a 4rem rail — the count degrades to a dot,
    // so the figure must survive in the accessible name instead.
    expect(screen.queryByText('3')).toBeNull();
    expect(container.querySelector('.bg-destructive')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Approvals, 3 awaiting review' }),
    ).toBeTruthy();
  });

  it('does not badge a disabled ("Soon") item', () => {
    renderItem({ count: 5, disabled: true, badge: 'Soon' });
    expect(screen.queryByText('5')).toBeNull();
  });
});

describe('SidebarGroup alert dot', () => {
  const renderGroup = (props: Partial<React.ComponentProps<typeof SidebarGroup>>) =>
    render(
      <TooltipProvider>
        <SidebarGroup
          icon={CalendarCheck}
          label="Leave"
          open={false}
          onToggle={() => {}}
          {...props}
        >
          <span>child</span>
        </SidebarGroup>
      </TooltipProvider>,
    );

  it('shows the red dot on a closed group with work waiting', () => {
    const { container } = renderGroup({ hasAlert: true, alertLabel: '3 awaiting review' });
    expect(container.querySelector('.bg-destructive')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Leave, 3 awaiting review' }),
    ).toBeTruthy();
  });

  it('drops the dot once the group is open, since the child pill is then visible', () => {
    const { container } = renderGroup({
      open: true,
      hasAlert: true,
      alertLabel: '3 awaiting review',
    });
    expect(container.querySelector('.bg-destructive')).toBeNull();
  });

  it('shows no dot when nothing is waiting', () => {
    const { container } = renderGroup({ hasAlert: false });
    expect(container.querySelector('.bg-destructive')).toBeNull();
  });
});
