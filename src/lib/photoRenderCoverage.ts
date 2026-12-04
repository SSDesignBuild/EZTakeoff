import type {DeckModel} from './deckModel';
import type {PhotoHouse} from './photoHouseModel';

/** A calibrated facade is evidence for one saved construction face only.
 * Never silently move the house photo to another side of a revised deck. */
export function photoConstructionCoverageIssue(photo:PhotoHouse,deck:DeckModel):string|null{
  if(!deck.edgeSegments.some(edge=>edge.index===photo.edge))
    return 'The saved house photo references an edge that is no longer on this deck. Re-align the photo to the current construction face.';
  if(!deck.houseEdgeIndices.includes(photo.edge))
    return deck.isFreestanding
      ? 'The freestanding deck has no confirmed house-facing edge in this photo. Align and verify the proposed construction face before saving client photo images.'
      : 'The saved house photo is aligned to a different deck edge than the proposed house connection. Capture or align a photo of the construction face.';
  return null;
}
