import { wrapAnsi } from "bun";

export function pwrite(ln: number, col: number, data: string): string {
    return `\x1b[${Math.round(ln)};${Math.round(col)}H${data}`;
}

export function wrap(data: string, columns: number): string {
    return wrapAnsi(data, Math.floor(columns), { hard: true, wordWrap: false });
}
