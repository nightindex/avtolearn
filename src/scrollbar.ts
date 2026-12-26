import { useLayoutEffect } from 'react'

// React calls the returned cleanup when a scroll region is replaced or unmounted.
export function autoHideScrollbar(element: HTMLElement | null) {
  if (!element) return
  const target = element === document.documentElement ? window : element
  const { dataset } = element
  let timer: number | undefined
  function hide() {
    dataset.scrollbar = 'idle'
  }
  function show() {
    if (dataset.scrollbar !== 'active') dataset.scrollbar = 'active'
    window.clearTimeout(timer)
    timer = window.setTimeout(hide, 700)
  }
  hide()
  target.addEventListener('scroll', show, { passive: true })
  return () => {
    target.removeEventListener('scroll', show)
    window.clearTimeout(timer)
    delete dataset.scrollbar
  }
}

export function usePageScrollbar() {
  useLayoutEffect(() => autoHideScrollbar(document.documentElement), [])
}
