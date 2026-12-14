import chalk from "chalk";

export const borders = {
    vertical: "│",
    horizontal: "─",
} as const;

export const style = {
    border: (text: string) => chalk.gray(text),
} as const;
