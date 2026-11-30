import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { strings } from '@petal/strings';
import { panelWidths, setPanelWidth } from '#app/lib/panels';
import { ResizablePanel } from './ResizablePanel';

const panel = () => screen.getByRole('complementary', { name: 'Members' });
const handle = () => screen.getByRole('separator', { name: strings.shell.panel.resize('Members') });

beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
    ) {
        const width = this.style.width.endsWith('px') ? parseFloat(this.style.width) : 250;
        return {
            width,
            height: 600,
            x: 0,
            y: 0,
            top: 0,
            left: 0,
            right: width,
            bottom: 600,
        } as DOMRect;
    });
    Object.defineProperty(window, 'innerWidth', { value: 1400, configurable: true });
});
afterEach(() => {
    setPanelWidth('members', undefined);
    vi.restoreAllMocks();
});

const renderPanel = () =>
    render(
        <ResizablePanel
            id="members"
            side="right"
            label="Members"
            defaultWidth="28ch"
            min={180}
            max={420}
        >
            people
        </ResizablePanel>,
    );

it('starts at its default width and resizes from the keyboard within limits', () => {
    renderPanel();
    expect(panel().style.width).toBe('28ch');
    fireEvent.keyDown(handle(), { key: 'ArrowLeft' });
    expect(panelWidths.get().members).toBe(266);
    expect(panel().style.width).toBe('266px');
    fireEvent.keyDown(handle(), { key: 'End' });
    expect(panelWidths.get().members).toBe(420);
    fireEvent.keyDown(handle(), { key: 'Home' });
    expect(panelWidths.get().members).toBe(180);
    expect(JSON.parse(localStorage.getItem('petal.panels')!)).toEqual({ members: 180 });
});

it('drags from its inner edge and resets on double click', () => {
    renderPanel();
    fireEvent.pointerDown(handle(), { button: 0, clientX: 1000, pointerId: 1 });
    fireEvent.pointerMove(handle(), { clientX: 940, pointerId: 1 });
    expect(panelWidths.get().members).toBe(310);
    fireEvent.pointerMove(handle(), { clientX: 200, pointerId: 1 });
    expect(panelWidths.get().members).toBe(420);
    fireEvent.pointerUp(handle(), { pointerId: 1 });
    fireEvent.pointerMove(handle(), { clientX: 1200, pointerId: 1 });
    expect(panelWidths.get().members).toBe(420);

    fireEvent.doubleClick(handle());
    expect(panelWidths.get().members).toBeUndefined();
    expect(panel().style.width).toBe('28ch');
});
