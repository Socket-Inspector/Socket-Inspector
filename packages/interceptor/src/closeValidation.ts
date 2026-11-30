import type { CloseError } from './types';

export const DEFAULT_CLOSE_CODE = 1000;
export const ABNORMAL_CLOSURE_CODE = 1006;
const MAX_CLOSE_REASON_BYTES = 123;

export type ValidateCloseArgs = {
  code: unknown;
  reason: unknown;
};

export type ValidatedClose =
  | { ok: true; code: number; reason: string }
  | { ok: false; error: Extract<CloseError, 'INVALID_CLOSE_CODE' | 'INVALID_CLOSE_REASON'> };

/**
 * Checks a consumer's close code and reason. Any code a close frame can carry (1000-4999)
 * is accepted, including ones a page can't pass to `close()`, since the consumer plays
 * the part of the server or network.
 */
export function validateClose({ code, reason }: ValidateCloseArgs): ValidatedClose {
  if (!Number.isInteger(code) || (code as number) < 1000 || (code as number) > 4999) {
    return { ok: false, error: 'INVALID_CLOSE_CODE' };
  }
  if (typeof reason !== 'string' || utf8ByteLength(reason) > MAX_CLOSE_REASON_BYTES) {
    return { ok: false, error: 'INVALID_CLOSE_REASON' };
  }
  // A lone surrogate is sent (and reported by `CloseEvent`) as U+FFFD, like a native close.
  return { ok: true, code: code as number, reason: reason.toWellFormed() };
}

/** Codes a browser lets a page pass to `WebSocket#close()`. */
export function isClientSendableCloseCode(code: number): boolean {
  return code === DEFAULT_CLOSE_CODE || (code >= 3000 && code <= 4999);
}

/** UTF-8 length of `text`, counting each lone surrogate as U+FFFD (3 bytes). */
export function utf8ByteLength(text: string): number {
  let length = 0;
  for (let index = 0; index < text.length; index++) {
    const unit = text.charCodeAt(index);
    if (unit < 0x80) {
      length += 1;
    } else if (unit < 0x800) {
      length += 2;
    } else if (isHighSurrogate(unit) && isLowSurrogate(text.charCodeAt(index + 1))) {
      length += 4;
      index++;
    } else {
      length += 3;
    }
  }
  return length;
}

function isHighSurrogate(unit: number): boolean {
  return unit >= 0xd800 && unit <= 0xdbff;
}

function isLowSurrogate(unit: number): boolean {
  return unit >= 0xdc00 && unit <= 0xdfff;
}
