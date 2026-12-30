// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { DEF, useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { bindUI } from './components/ui.jsx'
import { customExSheet, exerciseDetailSheet } from './sheets.jsx'
import { EXIDX, registerCustom, searchExercises } from './lib/exercises.js'
import { registerExerciseAliases } from './lib/exercise-aliases.js'
import { exerciseNameFor, _setLangState } from './lib/i18n-core.js'

bindUI(useUI)
let root, host
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  useStore.setState({ S: structuredClone(DEF), user: null, config: null })
  useUI.setState({ sheets: [], toastMsg: '' })
  registerCustom([])
  registerExerciseAliases({})
  _setLangState('en', null, null, null)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  registerCustom([])
  registerExerciseAliases({})
})
const render = () => act(() => root.render(useUI.getState().sheets.at(-1).render(() => {})))
const type = (el, value) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
const field = () => host.querySelector('input[aria-describedby]')
const click = text => act(() => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text).click())
const link = () => host.querySelector('.exalias-link')

it('stays one quiet line until asked, then saves other names and a shown name', () => {
  const ex = EXIDX['0025']
  exerciseDetailSheet(ex)
  render()
  expect(field()).toBeNull()
  expect(link().textContent.trim()).toBe('Add another name')
  act(() => link().click())
  expect(host.querySelector('label[for="' + field().id + '"]').textContent).toBe('Other names')
  type(field(), ' Bench press, Flat bench ')
  click('Save names')
  expect(useStore.getState().S.exAliases[ex.id]).toEqual(['Bench press', 'Flat bench'])
  expect(link().textContent.trim()).toBe('Also called Bench press, Flat bench')
  expect(host.textContent).toContain('Shown as')
  const chip = [...host.querySelectorAll('.exshown .chip')].find(b => b.textContent.trim() === 'Bench press')
  act(() => chip.click())
  expect(useStore.getState().S.exShownName[ex.id]).toBe('Bench press')
  registerExerciseAliases(useStore.getState().S.exAliases, useStore.getState().S.exShownName)
  expect(exerciseNameFor(ex)).toBe('Bench press')
  expect(searchExercises([ex], 'Flat bench')).toEqual([ex])
})

it('edits custom aliases and keeps them when the field is left closed', () => {
  const ex = { id: 'c1', n: 'My press', bp: 'shoulders', eq: 'barbell', custom: true, aliases: ['Old name'] }
  useStore.setState(s => ({ S: { ...s.S, customEx: [ex] } }))
  registerCustom([ex])
  customExSheet(ex)
  render()
  expect(link().textContent.trim()).toBe('Also called Old name')
  click('Save')
  expect(useStore.getState().S.customEx[0].aliases).toEqual(['Old name'])
  customExSheet(useStore.getState().S.customEx[0])
  render()
  act(() => link().click())
  type(field(), 'Viking lift')
  click('Save')
  expect(useStore.getState().S.customEx[0]).toMatchObject({ id: 'c1', n: 'My press', aliases: ['Viking lift'] })
})
