import '@story/shared';
import { describe, expect, it } from 'vitest';
import { createMockContext } from '../../../core/mock/mockContext';
import { EngineModule } from '../EngineModule';
import { createEngineMock } from '../engineMock';
import { createEngineSeed } from '../engineSeed';

const create = () => {
    const mock = createEngineMock(createMockContext());
    mock.load(createEngineSeed());
    return new EngineModule({ api: mock.routes });
};

describe('EngineModule', () => {
    it('reads the seeded section and the default of a missing one', async () => {
        const engine = create();
        expect(await engine.get('topbar')).toMatchObject({ exists: true, implemented: true });
        expect(await engine.get('onLinkClick')).toMatchObject({ exists: false, version: '' });
    });

    it('saves a section and removes it back to the default', async () => {
        const engine = create();
        const saved = await engine.save('onLinkClick', '', { description: 'Logs the link' });
        expect(saved).toMatchObject({ exists: true, implemented: false, description: 'Logs the link' });
        await expect(engine.save('onLinkClick', '', { description: 'Stale' })).rejects.toMatchObject({
            isStale: true,
        });
        expect(await engine.remove('onLinkClick', saved.version)).toMatchObject({ exists: false, version: '' });
    });
});
