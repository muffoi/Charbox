import { $ } from "bun";

import { App, LayoutDirection } from "./redraw";

const app = new App<0 | 1>({
    grid: {
        width: 5,
        height: 4,
    },
    direction: LayoutDirection.Vertical,
    windows: [
        { id: 0, size: 3 },
        { id: 1, size: 2 },
    ],
});

process.stdin.setRawMode(true);
process.stdin.setEncoding("utf8");

// Switch to alternate buffer + hide cur
await $`tput smcup`;
process.stdout.write("\x1b[?25l");

async function quit(err?: Error) {
    await $`tput rmcup`;
    process.stdout.write("\x1b[?25h");
    process.stdin.setRawMode(false);
    if (err) console.log(Bun.inspect(err, { colors: true }));
    process.exit();
}
process.on("uncaughtException", (err) => quit(err));

app.redrawApp();

const keybindMap = new Map<string, () => void>([["\u0003", quit]]);
const writeLogs = app.getWriter(1);

process.stdin.on("data", (data) => {
    const fn = keybindMap.get(data as string);

    if (typeof fn === "function") fn();
    else {
        writeLogs(JSON.stringify(data));
        app.redrawWindow(1);
    }
});
