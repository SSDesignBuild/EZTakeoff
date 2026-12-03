import type { PhotoPixels } from './housePhotoSuggestions';
import { photoHouseFromPixels } from './photoHouseModel';

self.onmessage = ({ data }: MessageEvent<{ image: PhotoPixels; edge: number; width: number }>) => {
  try {
    self.postMessage({ house: photoHouseFromPixels(data.image, data.edge, data.width) });
  } catch {
    self.postMessage({ house: null });
  }
};
