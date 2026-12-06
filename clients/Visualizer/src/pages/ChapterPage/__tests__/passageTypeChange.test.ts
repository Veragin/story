import '@story/shared'; // installs the global `_`
import { describe, expect, it } from 'vitest';
import type {
    TFinishPassageDto,
    TLinearPassageDto,
    TPassageDto,
    TPassageType,
    TRedirectPassageDto,
    TScreenPassageDto,
    TStartPassageDto,
} from '@story/protocol';
import { PASSAGE_TYPES } from '@story/shared';
import { changePassageType, targetsOf, withTargets } from '../PassageEditor/passageTypeChange';

const TARGET = 'village-thomas-forest';

const BASE = {
    passageId: 'village-thomas-path',
    chapterId: 'village',
    characterId: 'thomas',
    localId: 'path',
    version: 'v1',
    file: 'data/chapters/village/thomas.passages/path.ts',
    params: [],
    docComment: 'Thomas takes the path.',
    split: true,
    isReady: true,
    execute: { code: '() => {}' },
};

const START: TStartPassageDto = { ...BASE, type: 'start', description: 'Begin', nextPassageId: TARGET };
const SCREEN: TScreenPassageDto = {
    ...BASE,
    type: 'screen',
    title: 'Path',
    image: 'A path',
    body: [{ text: 'A fork', links: [{ text: 'Go on', passageId: TARGET }] }],
};
const LINEAR: TLinearPassageDto = {
    ...BASE,
    type: 'linear',
    title: 'Path',
    image: 'A path',
    body: 'Thomas walks.',
    nextPassageId: TARGET,
};
const REDIRECT: TRedirectPassageDto = { ...BASE, type: 'redirect', body: [{ redirect: TARGET }] };
const FINISH: TFinishPassageDto = { ...BASE, type: 'finish', nextPassageId: 'kingdom-thomas-visit' };

const ONE_TARGET: Record<TPassageType, TPassageDto> = {
    start: START,
    screen: SCREEN,
    linear: LINEAR,
    redirect: REDIRECT,
    finish: FINISH,
};

const PAIRS = PASSAGE_TYPES.flatMap((from) =>
    PASSAGE_TYPES.filter((to) => to !== from).map((to): [TPassageType, TPassageType] => [from, to])
);

const choice = (passageId: string, text = '') => ({ text, passageId });

describe('passageTypeChange', () => {
    it('reads the targets of every type', () => {
        expect(targetsOf(START)).toEqual([{ passageId: TARGET }]);
        expect(targetsOf(SCREEN)).toEqual([{ passageId: TARGET, text: 'Go on' }]);
        expect(targetsOf(LINEAR)).toEqual([{ passageId: TARGET }]);
        expect(targetsOf(REDIRECT)).toEqual([{ passageId: TARGET }]);
        expect(targetsOf(FINISH)).toBeNull();
        expect(targetsOf({ ...SCREEN, body: { code: 'body()' } })).toBeNull();
        expect(targetsOf({ ...LINEAR, nextPassageId: '' })).toEqual([]);
        expect(targetsOf({ ...SCREEN, body: [{ links: [choice('')] }] })).toEqual([]);
    });

    it.each(PAIRS)('carries the target from %s to %s and keeps the shared fields', (from, to) => {
        const { draft, dropped } = changePassageType(ONE_TARGET[from], to);
        expect(draft.type).toBe(to);
        expect(draft).toMatchObject({
            passageId: BASE.passageId,
            docComment: BASE.docComment,
            split: true,
            isReady: true,
            execute: BASE.execute,
        });
        if (from === 'finish') {
            expect(dropped).toEqual([]);
            expect(targetsOf(draft) ?? []).toEqual([]);
        } else if (to === 'finish') {
            expect(dropped.map((t) => t.passageId)).toEqual([TARGET]);
            expect(draft).toMatchObject({ nextPassageId: BASE.passageId });
        } else {
            expect(dropped).toEqual([]);
            expect(targetsOf(draft)?.map((t) => t.passageId)).toEqual([TARGET]);
        }
    });

    it('fills the defaults of the new type and copies the title and the image between screen and linear', () => {
        expect(changePassageType(SCREEN, 'linear').draft).toMatchObject({ title: 'Path', image: 'A path', body: '' });
        expect(changePassageType(LINEAR, 'screen').draft).toMatchObject({
            title: 'Path',
            image: 'A path',
            body: [{ links: [choice(TARGET)] }],
        });
        expect(changePassageType(REDIRECT, 'screen').draft).toMatchObject({ title: 'Path', image: '' });
        expect(changePassageType(SCREEN, 'start').draft).toMatchObject({ description: '', nextPassageId: TARGET });
        const withoutExecute = changePassageType({ ...SCREEN, execute: undefined }, 'redirect').draft;
        expect('execute' in withoutExecute).toBe(false);
    });

    it('reports the targets a type cannot hold', () => {
        const three: TScreenPassageDto = {
            ...SCREEN,
            body: [{ links: [choice('a', 'A'), choice('b', 'B')] }, { links: [choice('c', 'C')] }],
        };
        const { draft, dropped } = changePassageType(three, 'linear');
        expect(draft).toMatchObject({ nextPassageId: 'a' });
        expect(dropped).toEqual([
            { passageId: 'b', text: 'B' },
            { passageId: 'c', text: 'C' },
        ]);
    });

    it('keeps the conditions from redirect to screen, one body item per condition, and back', () => {
        const night = { code: 's.time.isNight' };
        const redirect: TRedirectPassageDto = {
            ...REDIRECT,
            body: [{ condition: night, redirect: 'a' }, { redirect: 'b' }, { condition: night, redirect: 'c' }],
        };
        const screen = changePassageType(redirect, 'screen').draft;
        expect(screen.type === 'screen' && screen.body).toEqual([
            { condition: night, links: [choice('a'), choice('c')] },
            { links: [choice('b')] },
        ]);
        const back = changePassageType(screen, 'redirect').draft;
        expect(back.type === 'redirect' && back.body).toEqual([
            { condition: night, redirect: 'a' },
            { condition: night, redirect: 'c' },
            { redirect: 'b' },
        ]);
    });

    it('restores the stashed choices, with their details, when the dropped targets come back', () => {
        const rich: TScreenPassageDto = {
            ...SCREEN,
            body: [
                {
                    condition: { code: 's.awake' },
                    text: 'Morning',
                    links: [{ ...choice(TARGET, 'Go'), autoPriortiy: 2 }],
                },
                { text: 'Evening', links: [choice('village-thomas-intro', 'Back')] },
            ],
        };
        const linear = changePassageType(rich, 'linear');
        expect(linear.dropped).toHaveLength(1);
        const back = changePassageType(linear.draft, 'screen', { stashed: rich, pending: linear.dropped });
        expect(back).toEqual({ draft: rich, dropped: [] });
        const retargeted = { ...linear.draft, nextPassageId: 'village-thomas-cave' };
        const changed = changePassageType(retargeted, 'screen', { stashed: rich }).draft;
        expect(changed.type === 'screen' && changed.body).toEqual([
            { condition: { code: 's.awake' }, text: 'Morning' },
            { text: 'Evening', links: [choice('village-thomas-cave')] },
        ]);
    });

    it('keeps the code body and the stashed targets when the targets are unknown', () => {
        const code: TScreenPassageDto = { ...SCREEN, body: { code: 'body()' } };
        expect(changePassageType(code, 'linear').draft).not.toHaveProperty('nextPassageId');
        expect(changePassageType(LINEAR, 'screen', { stashed: code }).draft).toMatchObject({
            body: [{ links: [choice(TARGET)] }],
        });
        const toFinish = changePassageType({ ...LINEAR, nextPassageId: undefined }, 'finish').draft;
        expect(changePassageType(toFinish, 'linear', { stashed: LINEAR }).draft).toMatchObject({
            nextPassageId: TARGET,
        });
        const dropped = changePassageType(LINEAR, 'finish');
        expect(changePassageType(dropped.draft, 'screen', { pending: dropped.dropped }).draft).toMatchObject({
            body: [{ links: [choice(TARGET)] }],
        });
    });

    it('removes the next passage of a sequential passage without targets', () => {
        const { draft, dropped } = withTargets(LINEAR, []);
        expect(draft).not.toHaveProperty('nextPassageId');
        expect(dropped).toEqual([]);
    });
});
