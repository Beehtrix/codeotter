// Models that reject sampling parameters: Claude 5, OpenAI GPT-5 and later, gpt-chat, o-series.
// They answer HTTP 400 to `temperature` (anything but the default), so no request body for these ids carries one.
// No imports on purpose: the CLI (tui/codeotter.ts) uses this and must not load core/models.ts, which reads .env and probes PocketBase on import.
export const refusesTemperature = (model: string): boolean =>
  /(^|\/)(claude-(opus|sonnet|haiku|fable)-5([-.]|$)|gpt-([5-9]|\d{2,})|gpt-chat|o\d)/.test(model);
