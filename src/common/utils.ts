import { wrapAnsi } from "bun";

import { CARRIAGE_RETURN_REPLACE } from "./unicode";

export type Writable = { write: (data: string) => void };

export function pwrite(ln: number, col: number, data: string): string {
    return `\x1b[${Math.round(ln)};${Math.round(col)}H${data}`;
}

export function wrap(data: string, columns: number, keepBareCarriage: boolean): string {
    return keepBareCarriage
        ? _wrap(data.replaceAll("\r", CARRIAGE_RETURN_REPLACE), columns).replaceAll(
              CARRIAGE_RETURN_REPLACE,
              "\r"
          )
        : _wrap(data, columns);
}

function _wrap(data: string, cols: number): string {
    return wrapAnsi(data, Math.floor(cols), { hard: true, wordWrap: false, trim: false });
}

export class InvalidStateError extends Error {
    override name = "InvalidStateError";

    constructor(message: string, options?: ErrorOptions) {
        super(message, options);
    }
}
