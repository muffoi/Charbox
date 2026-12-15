import chalk from "chalk";

import { EscapeCommand } from "../window";

export const borders = {
    vertical: "│",
    horizontal: "─"
} as const;

export const style = {
    border: (text: string) => chalk.gray(text)
} as const;

export const digits = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export const escapeCommandMap = new Map<string, EscapeCommand>([["H", EscapeCommand.CursorHome]]);

// Unicode noncharacter + \n to prevent wrapping
export const CARRIAGE_RETURN_REPLACE = "\ufdd0\n";
