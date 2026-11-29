import type { TMapFile } from '@story/protocol';
import type { TMapSeed } from './mapMock';

const createSampleMap = (): TMapFile => {
    const width = 12;
    const height = 8;
    const data: TMapFile['data'] = [];
    for (let i = 0; i < height; i++) {
        const row: TMapFile['data'][number] = [];
        for (let j = 0; j < width; j++) {
            const tile = i < 2 ? 'water' : j > 8 ? 'mountain' : (i + j) % 5 === 0 ? 'forest' : 'grass';
            row.push({ tile });
        }
        data.push(row);
    }
    data[4][3] = { tile: 'city', label: 'Village', description: 'A few houses and a tavern.' };
    data[3][7] = { tile: 'city', label: 'Castle', description: 'The seat of the kingdom.' };
    return {
        mapId: 'global',
        title: 'World',
        width,
        height,
        data,
        palette: {
            none: { name: 'None', color: '#000000' },
            grass: { name: 'Grass', color: '#D3E671' },
            water: { name: 'Water', color: '#9EC6F3' },
            forest: { name: 'Forest', color: '#89AC46' },
            mountain: { name: 'Mountain', color: '#B7B7B7' },
            city: { name: 'City', color: '#9F5255' },
        },
        locations: {
            village: {
                polygon: [
                    { x: 100, y: 180 },
                    { x: 260, y: 180 },
                    { x: 260, y: 320 },
                    { x: 100, y: 320 },
                ],
                fill: 'rgba(159, 82, 85, 0.35)',
            },
            kingdom: {
                polygon: [
                    { x: 380, y: 120 },
                    { x: 560, y: 140 },
                    { x: 540, y: 300 },
                    { x: 400, y: 280 },
                ],
            },
        },
        maps: [],
    };
};

export const createMapSeed = (): TMapSeed => ({ maps: [createSampleMap()] });
