/**
 * A description of a voice says how it sounds, never what it does to those who hear it («…и этот голос заставляет наклониться
 * ближе»). The request forbids it; what a model writes anyway is cut here. Pure.
 */
export const NO_VOICE_EFFECT = 'NEVER say what the voice or the speech does to anyone or how it is taken: no listeners, no impression, no effect, no reaction of others, nothing about wanting to listen, to come closer, to fall silent, to calm down or to shiver. Every sentence is about the sound or the speech itself and ends with it.';

const RE = [
  // «заставляет / хочется / невольно» + what the listener then does
  /(?<!\p{L})(?:заставля\p{L}*|заставит\p{L}*|вынужда\p{L}*|побужда\p{L}*|хочется|хотелось|тянет|невольно|поневоле)(?!\p{L})[^.!?…]*?(?<!\p{L})(?:прислуш\p{L}*|вслуш\p{L}*|слуша\p{L}*|наклон\p{L}*|податься|придвин\p{L}*|подойти|замолч\p{L}*|замолка\p{L}*|умолк\p{L}*|обернуться|оборачива\p{L}*|затихнуть|затаить)/iu,
  /(?<!\p{L})(?:заставля\p{L}*|вынужда\p{L}*)(?!\p{L})[^.!?…]*?(?<!\p{L})(?:собеседник\p{L}*|слушател\p{L}*|окружающ\p{L}*)/iu,
  /(?<!\p{L})(?:обволакива\p{L}*|заворажива\p{L}*|гипнотизиру\p{L}*|убаюкива\p{L}*|мурашк\p{L}*)/iu,
  /(?<!\p{L})(?:действует на|производит впечатление|не оставляет равнодушн\p{L}*)(?!\p{L})/iu,
  /(?<!\p{L})(?:собеседник\p{L}*|слушател\p{L}*|окружающ\p{L}*)[^.!?…]*?(?<!\p{L})(?:прислуш\p{L}*|вслуш\p{L}*|наклоня\p{L}*|придвига\p{L}*|замолка\p{L}*|затиха\p{L}*|успокаива\p{L}*)/iu,
];
const effect = text => RE.some(pattern => pattern.test(text));
const words = text => (text.match(/\p{L}+/gu) ?? []).length;

/** One sentence without its tail about the effect; '' when nothing worth keeping is left. */
function trimmed(sentence) {
  // the speaker's own lines are not touched
  if (!effect(sentence.replace(/«[^»]*»|"[^"]*"/g, ''))) return sentence;
  const breaks = [...sentence.matchAll(/(?:,| —| –|;|:)\s+|\s+(?=(?:и|а|но)\s)/gu)].reverse();
  for (const at of breaks) {
    const head = sentence.slice(0, at.index).trim();
    if (words(head) >= 3 && !effect(head)) return `${head.replace(/[,;:—–]+$/, '').trim()}.`;
  }
  return '';
}

export function stripVoiceEffects(text) {
  return String(text ?? '').split('\n').map(line => {
    if (!effect(line)) return line;
    const lead = /^\s*(?:[-•*]\s+)?/.exec(line)[0];
    const kept = (line.slice(lead.length).match(/[^.!?…]+(?:[.!?…]+[»")]*|$)/g) ?? []).map(item => trimmed(item.trim())).filter(Boolean);
    return kept.length ? lead + kept.join(' ') : null;
  }).filter(line => line !== null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
