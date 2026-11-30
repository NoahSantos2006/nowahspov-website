import { prepareMediaSources } from './media-source.mjs';
import { syncMedia } from './sync-media.mjs';
const sources = await prepareMediaSources();
await syncMedia(sources.photoSource);
