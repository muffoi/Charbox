import { borders, style } from "./unicode";

export enum LayoutDirection {
    Horizontal = 0,
    Vertical = 1,
}

interface Window<I> {
    size: number;
    id: I;
}

interface AppLayout<I> {
    size: number;
    direction: LayoutDirection;
    windows: Window<I>[];
}

interface ParentAppLayout<I> {
    grid: {
        width: number;
        height: number;
    };
    direction: LayoutDirection;
    windows: Window<I>[];
}

interface StandaloneWindow<I> {
    id: I;

    // fractional sizes (% of screen)
    fracX: number;
    fracY: number;
    fracWidth: number;
    fracHeight: number;

    // absolute sizes (n chars)
    abs?: {
        x: number;
        y: number;
        width: number;
        height: number;
    };

    buffer: string;
}

const term = process.stdout;
let tWidth: number;
let tHeight: number;

setSize();

process.on("SIGWINCH", setSize);

function setSize() {
    tWidth = term.columns;
    tHeight = term.rows;
}

function print(x: number, y: number, data: string, padToLength?: number) {
    term.cursorTo(Math.round(x), Math.round(y));
    term.write(data);
    if (padToLength && padToLength - data.length > 0)
        term.write(" ".repeat(padToLength - data.length));
}

function wrap(data: string, columns: number): string {
    return Bun.wrapAnsi(data, Math.floor(columns), { hard: true, wordWrap: false });
}

export class App<I extends string | number> {
    private layout: ParentAppLayout<I>;
    private windows: Map<I, StandaloneWindow<I>> = new Map();
    private computed: StandaloneWindow<I>[] = [];

    constructor(layout: ParentAppLayout<I>) {
        this.layout = layout;
        const {
            grid: { width, height },
        } = layout;

        let x = 0,
            y = 0;
        const isVertical = layout.direction;

        let i = 0;

        for (const win of layout.windows) {
            const rx = x / width,
                ry = y / width;

            const comp = {
                id: win.id,
                fracX: rx,
                fracY: ry,
                fracWidth: isVertical ? win.size / width : 1,
                fracHeight: isVertical ? 1 : win.size / height,
                buffer: "",
            };

            this.windows.set(win.id, comp);
            this.computed[i] = comp;

            if (isVertical) x += win.size;
            else y += win.size;
            i++;
        }

        process.on("SIGWINCH", () => this.redrawApp());
    }

    getWriter(id: I) {
        const win = this.windows.get(id);
        if (!win) throw new TypeError(`Invalid window ID: ${id}`);

        return (data: string) => {
            win.buffer += data;
        };
    }

    redrawWindow(id: I) {
        const win = this.windows.get(id);
        if (!win) throw new TypeError(`Invalid window ID: ${id}`);
        if (typeof win.abs !== "object")
            throw new TypeError(
                `Window ${id} has unspecified size. Run app.redrawApp() before redrawing individual windows.`,
            );

        const text = wrap(win.buffer, win.abs.width);

        Bun.write("text.json", JSON.stringify(text));

        let nl = text.indexOf("\n");
        let lineStart = 0;
        let lineNo = 0;

        while (nl !== -1) {
            if (nl > lineStart) {
                print(win.abs.x, win.abs.y + lineNo, text.substring(lineStart, nl), win.abs.width);
            } else {
                print(win.abs.x, win.abs.y + lineNo, " ".repeat(win.abs.width));
            }

            lineStart = nl + 1;
            lineNo++;
            nl = text.indexOf("\n", lineStart);
        }

        if (text.lastIndexOf("\n") < text.length - 1) {
            print(win.abs.x, win.abs.y + lineNo, text.substring(lineStart), win.abs.width);
        } else {
            print(win.abs.x, win.abs.y + lineNo, " ".repeat(win.abs.width));
        }
    }

    redrawApp() {
        term.cursorTo(0, 0);
        term.clearScreenDown();

        const isVertical = this.layout.direction;
        const dividerCount = this.computed.length - 1;

        let dist = 0;

        for (let i = 0; i < dividerCount; i++) {
            if (isVertical) {
                const width = tWidth - dividerCount;

                const absX = dist;

                dist += this.computed[i]!.fracWidth * width;

                for (let y = 0; y < tHeight; y++) {
                    print(dist, y, style.border(borders.vertical));
                }

                this.computed[i]!.abs = {
                    x: absX,
                    y: 0,
                    width: dist - absX,
                    height: tHeight,
                };

                dist += 1;
            } else {
                const height = tHeight - dividerCount;

                const absY = dist;

                dist += this.computed[i]!.fracHeight * height;

                print(0, dist, style.border(borders.horizontal.repeat(tWidth)));

                this.computed[i]!.abs = {
                    x: 0,
                    y: absY,
                    width: tWidth,
                    height: dist - absY,
                };

                dist += 1;
            }

            this.redrawWindow(this.computed[i]!.id);
        }

        const lastWin = this.computed.at(-1)!;

        if (isVertical) {
            lastWin.abs = {
                x: dist,
                y: 0,
                width: tWidth - dist,
                height: tHeight,
            };
        } else {
            lastWin.abs = {
                x: 0,
                y: dist,
                width: tWidth,
                height: tHeight - dist,
            };
        }

        this.redrawWindow(lastWin.id);

        Bun.write("test.json", JSON.stringify(this.computed, null, 4));
    }
}
