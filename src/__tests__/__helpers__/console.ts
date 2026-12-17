import { noop } from 'es-toolkit'

/** Silences `console.log` for the case, keeping each call so it can be asserted on. */
export const mockConsoleLog = () =>
  vi.spyOn(console, 'log').mockImplementation(noop)

/** The last string printed to `console.log`, as the terminal would show it. */
export const getLastLog = (): string =>
  vi.mocked(console.log).mock.calls.at(-1)?.[0]
