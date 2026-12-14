import { borders, style } from "./common/unicode";
import { pwrite } from "./common/utils";
import { LiveWindow } from "./window";

export enum LayoutDirection {
    Horizontal = 0,
    Vertical = 1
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

const term = process.stdout;
let tWidth: number;
let tHeight: number;

setSize();

process.on("SIGWINCH", setSize);

function setSize() {
    tWidth = term.columns;
    tHeight = term.rows;
}

export class App<I extends string | number> {
    private layout: ParentAppLayout<I>;
    private windows: Map<I, LiveWindow<I>> = new Map();
    private computed: LiveWindow<I>[] = [];

    constructor(layout: ParentAppLayout<I>) {
        this.layout = layout;
        const {
            grid: { width, height }
        } = layout;

        const isVertical = layout.direction;

        let i = 0;

        for (const win of layout.windows) {
            const comp = new LiveWindow(term, {
                id: win.id,
                fracWidth: isVertical ? win.size / width : 1,
                fracHeight: isVertical ? 1 : win.size / height
            });

            this.windows.set(win.id, comp);
            this.computed[i] = comp;
            i++;
        }

        process.on("SIGWINCH", () => this.renderApp());
    }

    getWindow(id: I): LiveWindow<I> {
        const win = this.windows.get(id);
        if (!win) throw new TypeError(`Invalid window ID: ${id}`);
        return win;
    }

    renderApp() {
        term.cursorTo(0, 0);
        term.clearScreenDown();

        const isVertical = this.layout.direction;
        const dividerCount = this.computed.length - 1;

        let dist = 1;
        let renderBuffer = "";

        for (let i = 0; i < dividerCount; i++) {
            const win = this.computed[i]!;

            if (isVertical) {
                const width = tWidth - dividerCount;

                const originColumn = dist;

                dist += win.fracWidth * width;

                for (let ln = 1; ln <= tHeight; ln++) {
                    renderBuffer += pwrite(ln, dist, style.border(borders.vertical));
                }

                win.abs = {
                    originColumn: originColumn,
                    originLine: 1,
                    width: dist - originColumn,
                    height: tHeight
                };

                dist += 1;
            } else {
                const height = tHeight - dividerCount;
                const originLine = dist;

                dist += win.fracHeight * height;

                renderBuffer += pwrite(dist, 1, style.border(borders.horizontal.repeat(tWidth)));

                win.abs = {
                    originColumn: 1,
                    originLine: originLine,
                    width: tWidth,
                    height: dist - originLine
                };

                dist += 1;
            }

            win.render();
        }

        const lastWin = this.computed.at(-1)!;

        if (isVertical) {
            lastWin.abs = {
                originColumn: dist,
                originLine: 1,
                width: tWidth - dist,
                height: tHeight
            };
        } else {
            lastWin.abs = {
                originColumn: 1,
                originLine: dist,
                width: tWidth,
                height: tHeight - dist
            };
        }

        lastWin.render();
        term.write(renderBuffer);

        // test
        Bun.write("test.json", JSON.stringify(this.computed, null, 4));
    }
}
