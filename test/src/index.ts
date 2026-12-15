import { $, inspect } from "bun";
import chalk from "chalk";
import { App, ClearLineMode, LayoutDirection } from "charbox";

import { benchSync } from "./perf";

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
    ],
    style: {
        border: chalk.gray
    }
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
        logs.resetBuffer();
        logs.write(`\n${chalk.bold.yellow("Last input:")}\n`);
        logs.write(JSON.stringify(data));
        logs.clearLine(ClearLineMode.AfterCursor);
        logs.render();
    }
});

// "xxxx"
logs.write("0123456789");
logs.write("\rxxxx\x1b[K");

// "x  x"
logs.write("\n0123456789");
logs.write("\rx  x\x1b[0K");

// "    456789"
logs.write("\n0123456789");
logs.write("\rxxxx\x1b[1K");

// "    xxxx"
logs.write("\n0123456789");
logs.write("\rxxxx\x1b[2Kxxxx");

const perf = app.getWindow(0);
const time = app.getWindow(2);
time.cursorTo(1, 1);
time.write(chalk.gray(`PID: ${process.pid}`) + "\n");

setInterval(() => {
    time.clearLine(ClearLineMode.WholeLine);
    time.write(chalk.green(`Uptime: ${Math.floor(process.uptime())} seconds\r`));
    perf.resetBuffer();
    perf.write(chalk.blue.italic(benchSync(() => time.render())));
    perf.clearLine(ClearLineMode.AfterCursor);
    perf.render();
}, 1000);
