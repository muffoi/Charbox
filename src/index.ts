import { $, inspect } from "bun";
import chalk from "chalk";

import { App, LayoutDirection } from "./app";
import { benchSync } from "./common/perf";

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
        logs.write(`\n${chalk.bold.yellow("Last input:")}\n\x1b[K${JSON.stringify(data)}`);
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
time.write(`\x1b[2;2H${chalk.gray(`PID: ${process.pid}`)}\n`);

setInterval(() => {
    time.write(chalk.green(`\x1b[2KUptime: ${Math.floor(process.uptime())} seconds\r`));
    perf.clear();
    perf.write(chalk.blue.italic(benchSync(() => time.render())) + "\x1b[K");
    perf.render();
}, 1000);
