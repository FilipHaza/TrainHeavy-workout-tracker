import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from '../BottomSheet';

describe('BottomSheet swipe-to-dismiss', () => {
  it('dismisses when swiped down past threshold from the header handle', () => {
    const onClose = vi.fn();
    render(
      <BottomSheet open onClose={onClose} title="Add Exercises">
        <div>List item</div>
      </BottomSheet>,
    );

    const headerTitle = screen.getByText('Add Exercises');
    fireEvent.touchStart(headerTitle, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(headerTitle, { touches: [{ clientY: 240 }] });
    fireEvent.touchEnd(headerTitle);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('dismisses when pulling down from the top of the body content', () => {
    const onClose = vi.fn();
    render(
      <BottomSheet open onClose={onClose} title="Add Exercises">
        <div>List item</div>
      </BottomSheet>,
    );

    const item = screen.getByText('List item');
    fireEvent.touchStart(item, { touches: [{ clientY: 150 }] });
    fireEvent.touchMove(item, { touches: [{ clientY: 170 }] });
    fireEvent.touchMove(item, { touches: [{ clientY: 310 }] });
    fireEvent.touchEnd(item);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not dismiss on a tiny downward touch below threshold', () => {
    const onClose = vi.fn();
    render(
      <BottomSheet open onClose={onClose} title="Add Exercises">
        <div>List item</div>
      </BottomSheet>,
    );

    const headerTitle = screen.getByText('Add Exercises');
    fireEvent.touchStart(headerTitle, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(headerTitle, { touches: [{ clientY: 120 }] });
    fireEvent.touchEnd(headerTitle);

    expect(onClose).not.toHaveBeenCalled();
  });
});
