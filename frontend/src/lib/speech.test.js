// @vitest-environment happy-dom
import { afterEach, describe, expect, test } from 'vitest'
import {
  speechRateNum, speechPitchNum, setSpeechRate, setSpeechPitch, voiceOpts,
  pickedVoice, setPickedVoice, voiceSpeaks, voiceLabel, listVoices, SPEECH_MIN, SPEECH_MAX,
} from './speech.js'

afterEach(() => { setPickedVoice('') })

describe('speed, pitch and the voice pick', () => {
  test('the old Slow/Normal/Fast field still sets the speed', () => {
    expect(speechRateNum({})).toBe(1)
    expect(speechRateNum({ speechRate: 'slow' })).toBe(0.8)
    expect(speechRateNum({ speechRate: 'fast' })).toBe(1.25)
    expect(speechPitchNum({})).toBe(1)
  })

  test('a number wins, stays between 0.5 and 2, and writes the old field', () => {
    const s = {}
    setSpeechRate(s, 0.2)
    expect(s.speechRateN).toBe(SPEECH_MIN)
    expect(s.speechRate).toBe('slow')
    setSpeechRate(s, 1)
    expect(s.speechRate).toBe('normal')
    setSpeechRate(s, 1.5)
    expect(s.speechRateN).toBe(1.5)
    expect(s.speechRate).toBe('fast')
    setSpeechRate(s, 9)
    expect(s.speechRateN).toBe(SPEECH_MAX)
    setSpeechPitch(s, 0.7)
    expect(speechPitchNum(s)).toBe(0.7)
    expect(voiceOpts(s)).toMatchObject({ rate: 2, pitch: 0.7, voice: '' })
  })

  test('the voice id stays on this device', () => {
    setPickedVoice('en-gb-1')
    expect(pickedVoice()).toBe('en-gb-1')
    expect(localStorage.getItem('og_speech_voice')).toBe('en-gb-1')
    setPickedVoice('')
    expect(pickedVoice()).toBe('')
  })

  test('a voice speaks a language when the language matches, any region', () => {
    expect(voiceSpeaks('en-US', 'en-GB')).toBe(true)
    expect(voiceSpeaks('ru-RU', 'en-GB')).toBe(false)
    expect(voiceLabel({ name: 'en-us-x-nfh-local', lang: 'en-US' }, 'en')).toMatch(/NFH/)
    expect(voiceLabel({ name: 'Daniel', lang: 'en-GB' })).toBe('Daniel')
  })

  test('the browser list keeps this language and puts the exact region first', async () => {
    const voices = [
      { voiceURI: 'ru', name: 'Milena', lang: 'ru-RU', localService: true },
      { voiceURI: 'us', name: 'Samantha', lang: 'en-US', localService: true, default: true },
      { voiceURI: 'gb', name: 'Daniel', lang: 'en-GB', localService: true },
    ]
    window.speechSynthesis = { getVoices: () => voices, addEventListener() {}, removeEventListener() {} }
    window.SpeechSynthesisUtterance = function () {}
    const list = await listVoices({ lang: 'en-GB' })
    expect(list.map(v => v.id)).toEqual(['gb', 'us'])
  })
})
