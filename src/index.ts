import { $, inspect } from "bun";

import { App, LayoutDirection } from "./app";

const app = App.from<0 | 1 | 2>({
    grid: {
        width: 5,
        height: 4
    },
    direction: LayoutDirection.Vertical,
    windows: [
        { id: 0, size: 1 },
        { id: 1, size: 2 },
        { id: 2, size: 2 }
    ]
});

async function exit(err?: Error) {
    await app.quit();
    if (err) console.log(inspect(err, { colors: true }));
    process.exit();
}

process.on("uncaughtException", (err) => exit(err));

const keybindMap = new Map<string, () => void>([["\u0003", exit]]);
const logs = app.getWindow(1);

process.stdin.on("data", (data) => {
    const fn = keybindMap.get(data as string);

    if (typeof fn === "function") fn();
    else {
        logs.clear();
        logs.write(`\nLast input:\n${JSON.stringify(data)}`);
        logs.render();
    }
});

const time = app.getWindow(2);
time.write(`\x1b[2;2HPID: ${process.pid}\n`);

setInterval(() => {
    time.write(`Uptime: ${Math.floor(process.uptime())} seconds\r`);
    time.render();
}, 1000);
