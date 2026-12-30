import { shedding } from './shedding.js';

export default shedding({
    id: 'clash', title: 'Colour Clash', classic: false, description: 'Fast colours and numbers with skips, turns, draws and storms. Set the size of the deck yourself.',
    extra: [
        { key: 'colors', label: 'Colours', type: 'number', domainMin: 2, domainMax: 8, default: 4 }, { key: 'high', label: 'Highest number', type: 'number', domainMin: 3, domainMax: 15, default: 9 }, { key: 'actions', label: 'Action cards of a kind per colour', type: 'number', domainMin: 0, domainMax: 4, default: 2 },
        { key: 'wilds', label: 'Wild cards of a kind', type: 'number', domainMin: 0, domainMax: 10, default: 4 }, { key: 'stack', label: 'Drawing cards can be stacked', type: 'toggle', default: true },
    ],
});
