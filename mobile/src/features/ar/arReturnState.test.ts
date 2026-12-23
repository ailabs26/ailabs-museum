import {
  clearArReturnState,
  consumeArReturnState,
  peekArReturnState,
  saveArReturnState,
} from './arReturnState';

describe('arReturnState', () => {
  beforeEach(() => {
    clearArReturnState();
  });

  it('saves, peeks, and consumes return state for the matching room', () => {
    saveArReturnState({
      roomSlug: 'rotunda',
      exhibitId: 'ex-1',
      hotspotId: 'hs-2',
      viewMode: '3d',
    });

    expect(peekArReturnState()).toEqual({
      roomSlug: 'rotunda',
      exhibitId: 'ex-1',
      hotspotId: 'hs-2',
      viewMode: '3d',
    });

    expect(consumeArReturnState('other-room')).toBeNull();
    expect(consumeArReturnState('rotunda')).toEqual({
      roomSlug: 'rotunda',
      exhibitId: 'ex-1',
      hotspotId: 'hs-2',
      viewMode: '3d',
    });
    expect(peekArReturnState()).toBeNull();
  });
});
