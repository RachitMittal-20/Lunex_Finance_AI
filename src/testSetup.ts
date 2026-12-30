// Runs before every unit test file. jsdom, the pretend browser in unit tests, never lays anything
// out, so it lacks the browser features that report sizes, fonts and comfort settings.
// These stand-ins do nothing. e2e/today.spec.ts checks the real ones in a real browser.
if (typeof window !== 'undefined') {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Object.defineProperty(document, 'fonts', { value: new EventTarget() })
  window.matchMedia = (media) => Object.assign(new EventTarget(), { matches: false, media }) as MediaQueryList
}
