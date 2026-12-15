import { wrapAnsi } from "bun";

export type Writable = { write: (data: string) => void };

export function pwrite(ln: number, col: number, data: string): string {
    return `\x1b[${Math.round(ln)};${Math.round(col)}H${data}`;
}

export function wrap(data: string, columns: number): string {
    return wrapAnsi(data, Math.floor(columns), { hard: true, wordWrap: false,  trim: false });
}

export class InvalidStateError extends Error {
    override name = "InvalidStateError";

    constructor(message: string, options?: ErrorOptions) {
        super(message, options);
    }
}
