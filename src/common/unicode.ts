import chalk from "chalk";
export const borders = {
    vertical: "│",
    horizontal: "─"
} as const;

export const style = {
    border: (text: string) => chalk.gray(text)
} as const;

export const digits = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export enum EscapeCommand {
    CursorHome,
    ClearLine
}

export const escapeCommandMap = new Map<string, EscapeCommand>([
    ["H", EscapeCommand.CursorHome],
    ["K", EscapeCommand.ClearLine]
]);

// Unicode noncharacter + \n to prevent wrapping
export const CARRIAGE_RETURN_REPLACE = "\ufdd0\n";

// Custom Charbox representations for ANSI sequences
export enum CharboxCommand {
    MoveTo,
    Clear
}

export enum CharboxChar {
    MoveTo = "\ufdd0",
    Clear = "\ufdd1"
}

export const charboxCommandMap = new Map<string, CharboxCommand>([
    [CharboxChar.MoveTo, CharboxCommand.MoveTo],
    [CharboxChar.Clear, CharboxCommand.Clear]
]);

export const MAX_UNICODE_INTEGER = "\uffff".charCodeAt(0);

// 16 chars
const minReserverChar = "\ufdd0".charCodeAt(0);
const maxReserverChar = "\ufddf".charCodeAt(0);

export function isReservedChar(charCode: number): boolean {
    return minReserverChar <= charCode && charCode <= maxReserverChar;
}
