import { type Behavior, GoogleGenAI, Modality, type ThinkingLevel } from '@google/genai'
import type { Lang } from '../content/types'
import { TOOL_DECLARATIONS } from './config'

// Turns the server-built tutor instructions into a short-lived Gemini credential. The browser
// connects to Gemini directly with it; the real API key never leaves the server.
export interface TokenIssuer {
  issue(config: { instructions: string; lang: Lang }): Promise<{ token: string; expiresAt: string }>
}

export interface GeminiIssuerOptions {
  model: string
  apiVersion: string
  voiceName: string
  /** The credential stops accepting messages after this many seconds (the session time limit). */
  maxSessionSeconds: number
}

const LANGUAGE_CODE = { es: 'es-US', en: 'en-US' } as const

export function createGeminiTokenIssuer(apiKey: string, opts: GeminiIssuerOptions): TokenIssuer {
  const client = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: opts.apiVersion } })
  return {
    async issue({ instructions, lang }) {
      const expiresAt = new Date(Date.now() + opts.maxSessionSeconds * 1000).toISOString()
      const token = await client.authTokens.create({
        config: {
          uses: 1, // one session; resuming after a dropped connection does not count as a use
          expireTime: expiresAt,
          newSessionExpireTime: new Date(Date.now() + 60_000).toISOString(),
          // When constraints are set the SDK locks the WHOLE config: the browser cannot change
          // the instructions, tools, voice or transcription settings.
          liveConnectConstraints: {
            model: opts.model,
            config: {
              responseModalities: [Modality.AUDIO],
              systemInstruction: instructions,
              tools: [
                {
                  functionDeclarations: TOOL_DECLARATIONS.map((t) => ({
                    name: t.name,
                    description: t.description,
                    parameters: t.parameters as never,
                    behavior: t.behavior as Behavior,
                  })),
                },
              ],
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: opts.voiceName } },
                languageCode: LANGUAGE_CODE[lang],
              },
              thinkingConfig: { thinkingLevel: 'MINIMAL' as ThinkingLevel },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              sessionResumption: {},
            },
          },
        },
      })
      if (!token.name) throw new Error('Gemini returned no token')
      return { token: token.name, expiresAt }
    },
  }
}
