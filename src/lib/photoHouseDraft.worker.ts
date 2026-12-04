import type { PhotoPixels } from './housePhotoSuggestions';
import {scalePhotoDraft} from './housePhotoScale';
import { photoHouseFromPixels } from './photoHouseModel';

self.onmessage = ({ data }: MessageEvent<{ image: PhotoPixels; edge: number; width: number }>) => {
  try {
    const draft=photoHouseFromPixels(data.image,data.edge,data.width);
    self.postMessage({house:draft&&scalePhotoDraft(data.image,draft)});
  } catch {
    self.postMessage({ house: null });
  }
};
