import { afterEach, describe, expect, it } from 'vitest';
import { darkTheme } from '../../../app/theme';
import { get, mount, unmount } from '../../../test-utils/dom';
import { Tooltip } from '../Tooltip';

describe('Tooltip', () => {
    afterEach(unmount);

    it('sits at the given point and lets the pointer through to the canvas', () => {
        mount(
            <Tooltip x={24} y={38}>
                <strong>Title</strong>
            </Tooltip>
        );
        const el = get('[style*="left"]');
        expect(el.style.left).toBe('24px');
        expect(el.style.top).toBe('38px');
        const style = getComputedStyle(el);
        expect(style.position).toBe('absolute');
        expect(style.pointerEvents).toBe('none');
        expect(style.maxWidth).toBe('320px');
    });

    it('draws the panel from the theme and the compact variant in fixed colours', () => {
        mount(
            <Tooltip x={0} y={0}>
                panel
            </Tooltip>
        );
        const panel = getComputedStyle(get('[style*="left"]'));
        expect(panel.padding).toBe('6px 10px');
        expect(panel.borderRadius).toBe('6px');
        expect(panel.whiteSpace).toBe('pre-wrap');
        expect(panel.zIndex).toBe('2');
        expect(panel.fontSize).toBe(
            String(darkTheme.typography.small.fontSize)
        );
        unmount();

        mount(
            <Tooltip x={0} y={0} variant="compact">
                compact
            </Tooltip>
        );
        const compact = getComputedStyle(get('[style*="left"]'));
        expect(compact.padding).toBe('4px 8px');
        expect(compact.borderRadius).toBe('4px');
        expect(compact.color).toBe('rgb(238, 238, 238)');
        expect(compact.whiteSpace).not.toBe('pre-wrap');
        expect(compact.fontSize).toBe(
            String(darkTheme.typography.meta.fontSize)
        );
    });
});
