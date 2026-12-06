// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type {
    TLinearPassageDto,
    TPassageDto,
    TRedirectPassageDto,
    TScreenPassageDto,
    TStartPassageDto,
} from '@story/protocol';
import { clearEditorMode, initialMode, saveEditorMode, savedEditorMode } from '../PassageEditor/editorMode';
import { setUiState } from '../../../core/uiState';

const BASE = {
    version: '1',
    file: 'intro.ts',
    passageId: 'village-thomas-intro',
    chapterId: 'village',
    characterId: 'thomas',
    localId: 'intro',
    params: [],
    docComment: '',
    isReady: false,
    split: false,
};

const screen = (body: TScreenPassageDto['body']): TPassageDto => ({
    ...BASE,
    type: 'screen',
    title: 'Intro',
    image: '',
    body,
});

const linear = (body: TLinearPassageDto['body']): TPassageDto => ({
    ...BASE,
    type: 'linear',
    title: 'Intro',
    image: '',
    body,
});

const redirect = (body: TRedirectPassageDto['body']): TPassageDto => ({
    ...BASE,
    type: 'redirect',
    body,
});

const start = (description: TStartPassageDto['description']): TPassageDto => ({
    ...BASE,
    type: 'start',
    description,
});

const finish: TPassageDto = { ...BASE, type: 'finish', nextPassageId: '' };

const CHOICE = { text: 'Go', passageId: 'village-thomas-forest' };

beforeEach(() => sessionStorage.clear());

describe('initialMode', () => {
    it('starts a screen in draft until some body item has text', () => {
        expect(initialMode(screen([]))).toBe('draft');
        expect(initialMode(screen([{ links: [CHOICE] }, { text: ' ', links: [CHOICE] }]))).toBe('draft');
        expect(initialMode(screen([{ links: [CHOICE] }, { text: 'Morning' }]))).toBe('full');
        expect(initialMode(screen([{ text: { code: 'greeting' } }]))).toBe('full');
        expect(initialMode(screen({ code: 'items' }))).toBe('full');
    });

    it('starts a linear passage in draft until the body is written', () => {
        expect(initialMode(linear(''))).toBe('draft');
        expect(initialMode(linear('Walking'))).toBe('full');
        expect(initialMode(linear({ code: 'text' }))).toBe('full');
    });

    it('starts a redirect in draft until it has a redirect', () => {
        expect(initialMode(redirect([]))).toBe('draft');
        expect(initialMode(redirect([{ redirect: 'village-thomas-forest' }]))).toBe('full');
        expect(initialMode(redirect({ code: 'items' }))).toBe('full');
    });

    it('starts a start passage in draft until the description is written', () => {
        expect(initialMode(start(''))).toBe('draft');
        expect(initialMode(start('Morning'))).toBe('full');
        expect(initialMode(start({ code: 'text' }))).toBe('full');
    });

    it('always starts a finish passage in full', () => {
        expect(initialMode(finish)).toBe('full');
    });
});

describe('savedEditorMode', () => {
    it('falls back to the initial mode when nothing valid is saved', () => {
        expect(savedEditorMode(linear(''))).toBe('draft');
        expect(savedEditorMode(finish)).toBe('full');
        setUiState('passageEditorMode:village-thomas-intro', 'other');
        expect(savedEditorMode(linear('Walking'))).toBe('full');
    });

    it('returns the saved mode for every type until it is cleared', () => {
        saveEditorMode('village-thomas-intro', 'draft');
        expect(savedEditorMode(screen([{ text: 'Morning' }]))).toBe('draft');
        expect(savedEditorMode(linear('Walking'))).toBe('draft');
        expect(savedEditorMode(redirect([{ redirect: 'village-thomas-forest' }]))).toBe('draft');
        expect(savedEditorMode(start('Morning'))).toBe('draft');
        expect(savedEditorMode(finish)).toBe('draft');

        saveEditorMode('village-thomas-intro', 'full');
        expect(savedEditorMode(screen([]))).toBe('full');
        expect(savedEditorMode(linear(''))).toBe('full');
        expect(savedEditorMode(redirect([]))).toBe('full');
        expect(savedEditorMode(start(''))).toBe('full');

        clearEditorMode('village-thomas-intro');
        expect(savedEditorMode(screen([]))).toBe('draft');
    });
});
