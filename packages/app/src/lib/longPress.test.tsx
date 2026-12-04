import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { useLongPress } from './longPress';

const held = vi.fn();
const clicked = vi.fn();

function Row() {
    const press = useLongPress(held);
    return (
        <button type="button" onClick={clicked} {...press}>
            row
        </button>
    );
}

beforeEach(() => {
    vi.useFakeTimers();
    held.mockClear();
    clicked.mockClear();
    render(<Row />);
});
afterEach(() => vi.useRealTimers());

const row = () => screen.getByRole('button');
const touch = { pointerType: 'touch', clientX: 10, clientY: 10 };

it('fires after a hold and swallows the click that ends it', () => {
    fireEvent.pointerDown(row(), touch);
    act(() => vi.advanceTimersByTime(500));
    expect(held).toHaveBeenCalledTimes(1);
    fireEvent.contextMenu(row());
    expect(held).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(row(), touch);
    fireEvent.click(row());
    expect(clicked).not.toHaveBeenCalled();
    fireEvent.click(row());
    expect(clicked).toHaveBeenCalledTimes(1);
});

it('lets a tap or a scroll through', () => {
    fireEvent.pointerDown(row(), touch);
    fireEvent.pointerUp(row(), touch);
    fireEvent.click(row());
    expect(clicked).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(row(), touch);
    fireEvent.pointerMove(row(), { ...touch, clientY: 40 });
    act(() => vi.advanceTimersByTime(500));
    expect(held).not.toHaveBeenCalled();
});

it('opens on right-click without eating the next click', () => {
    fireEvent.pointerDown(row(), { pointerType: 'mouse' });
    fireEvent.contextMenu(row());
    expect(held).toHaveBeenCalledTimes(1);
    fireEvent.click(row());
    expect(clicked).toHaveBeenCalledTimes(1);
});
