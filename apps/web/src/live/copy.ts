import type { Lang } from '../api/types'

// Mirror of offTopicMessage in apps/api/src/live/config.ts: what the model is told to say out loud.
export function offTopicMessage(strike: number, lang: Lang): string {
  const left = Math.max(0, 3 - strike)
  if (lang === 'es') {
    return strike >= 3
      ? 'Tercer aviso. Despídete con amabilidad en una frase: cerramos la llamada por ahora. No digas nada más.'
      : `Dile con amabilidad que solo puedes ayudar con ajedrez y que si sigue preguntando otras cosas cerrarás la llamada. ${left === 1 ? 'Le queda 1 aviso' : `Le quedan ${left} avisos`}. Luego vuelve a la lección.`
  }
  return strike >= 3
    ? 'Third warning. Say a kind one-sentence goodbye: we are ending the call for now. Say nothing else.'
    : `Kindly say you can only help with chess and that if they keep asking about other things you will end the call. They have ${left} warning${left === 1 ? '' : 's'} left. Then go back to the lesson.`
}
