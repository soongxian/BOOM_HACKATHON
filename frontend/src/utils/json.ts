// JSON payloads may omit properties before they are serialized.
export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject
export type JsonObject = { [key: string]: JsonValue | undefined }

export const record = (value: JsonValue | undefined): JsonObject =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {}
export const list = (value: JsonValue | undefined): JsonValue[] => Array.isArray(value) ? value : []
