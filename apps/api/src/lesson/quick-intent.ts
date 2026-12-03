import type { Intent } from '../llm'

// Understands the obvious short answers ("sí", "no entendí", "repite", "con otras
// palabras") without a model call. Anything it is not sure about returns null and
// goes to the LLM classifier. Spanish and English lists are merged: they do not collide.

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // accents
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const REPHRASE = /otras palabras|otra forma|otra manera|otro modo|mas simple|mas sencillo|diferente|other words|another way|differently|simpler|rephrase/
const REPEAT = /^(repite|repitelo|repetir|otra vez|de nuevo|una vez mas|again|repeat|say it again|say that again)\b/

const YES_CLEAR = ['si', 'si claro', 'claro', 'claro que si', 'vale', 'ok', 'okay', 'dale', 'listo', 'perfecto', 'entendido', 'entiendo', 'yes', 'yeah', 'yep', 'sure', 'got it', 'understood', 'i understand', 'clear']
const NO_CLEAR = ['no', 'no entendi', 'no entiendo', 'no mucho', 'no del todo', 'nope', 'not really', 'i didnt understand', 'i dont understand']
const YES_CLOSE = ['si', 'claro que si', 'yes', 'yeah', 'yep', 'i do']
const NO_CLOSE = ['no', 'nope', 'no gracias', 'ninguna', 'nada', 'no tengo', 'no tengo preguntas', 'no thanks', 'none', 'nothing', 'no questions', 'i dont have any']

export function quickIntent(text: string, context: 'clear' | 'close'): Intent | null {
  const t = normalize(text)
  if (!t) return null
  if (REPHRASE.test(t)) return 'rephrase'
  // "explícamelo otra vez" is ambiguous (replay or rephrase?): the LLM decides.
  if (REPEAT.test(t) && !t.includes('explic')) return 'repeat'
  const [yes, no] = context === 'clear' ? [YES_CLEAR, NO_CLEAR] : [YES_CLOSE, NO_CLOSE]
  if (yes.includes(t)) return 'yes'
  if (no.includes(t)) return 'no'
  return null
}
