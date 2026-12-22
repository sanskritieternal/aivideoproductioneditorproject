/** The real services behind the words of a clip: the transcription chosen in Settings, with the spending limits. */
import { hearingRoute } from '../clipping/clippingApp';
import { soundPart } from '../editSound/mediaSound';
import { checkSpend, recordSpend } from '../services/spendGuard';
import { transcribeAudioWithSelectedProvider } from '../services/transcriptionService';
import type { MediaItem } from '../types';
import type { Range } from './cutPlan';
import { hearClip, type Heard } from './hearClip';

export { hearingRoute };

export const hearClipWithServices = (media: MediaItem, span: Range, onStatus?: (text: string) => void): Promise<Heard> => {
  let runItems = 0;
  return hearClip(media, span, {
    sound: soundPart,
    transcribe: (audio) => transcribeAudioWithSelectedProvider(audio),
    spend: () => {
      const route = hearingRoute(0);
      if (route.free) return;
      const decision = checkSpend({ items: 1, provider: route.provider, runItems });
      if (!decision.ok) throw new Error(decision.reason);
      recordSpend({ items: 1, provider: route.provider });
      runItems += 1;
    },
  }, (done, total) => onStatus?.(total > 1 ? `Turning the speech into words, part ${done + 1} of ${total}…` : 'Turning the speech into words…'));
};
