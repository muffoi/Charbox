import { $ } from "bun";

import { borders } from "./common/unicode";
import { InvalidStateError, pwrite } from "./common/utils";
import { LiveWindow, type WindowConfig } from "./window";

export enum LayoutDirection {
    Horizontal = 0,
    Vertical = 1
}

export interface Window<I> {
    id: I;
    size: number;
    config?: Partial<WindowConfig>;
}

interface AppLayout<I> {
    size: number;
    direction: LayoutDirection;
    windows: Window<I>[];
}

export interface ParentAppStyleConfig {
    border: (text: string) => string;
}

export interface ParentAppLayout<I> {
    grid: {
        width: number;
        height: number;
    };
    style?: Partial<ParentAppStyleConfig>;
    direction: LayoutDirection;
    windows: Window<I>[];
}

const term = process.stdout;
let tWidth: number;
let tHeight: number;

let app: App<any> | null = null;

setSize();

process.on("SIGWINCH", () => {
    setSize();
    if (app) app.renderApp();
});

function setSize() {
    tWidth = term.columns;
    tHeight = term.rows;
}

const noStyle = (text: string) => text;

const defaultStyleConfig: ParentAppStyleConfig = {
    border: noStyle
};

export class App<I extends string | number> {
    private layout: ParentAppLayout<I>;
    private windows: Map<I, LiveWindow<I>> = new Map();
    private computed: LiveWindow<I>[] = [];
    private isActive: boolean;
    private style: ParentAppStyleConfig;

    private constructor(layout: ParentAppLayout<I>) {
        this.layout = layout;
        this.isActive = true;
        this.style = {
            ...defaultStyleConfig,
            ...(layout.style ?? {})
        };

        const {
            grid: { width, height }
        } = layout;

        const isVertical = layout.direction;

        for (const winLayout of layout.windows) {
            const window = new LiveWindow(this, {
                stream: term,
                id: winLayout.id,
                fracWidth: isVertical ? winLayout.size / width : 1,
                fracHeight: isVertical ? 1 : winLayout.size / height,
                config: winLayout.config
            });

            this.windows.set(winLayout.id, window);
            this.computed.push(window);
        }

        process.stdin.setRawMode(true);
        process.stdin.setEncoding("utf8");

        // Switch to alternate buffer, hide cur, render
        $`tput smcup`.then(() => {
            process.stdout.write("\x1b[?25l");
            this.renderApp();
        });
    }

    static from<I extends string | number>(layout: ParentAppLayout<I>): App<I> {
        if (!app) app = new App(layout);
        return app;
    }

    getWindow(id: I): LiveWindow<I> {
        this._ensureState("getWindow");
        const win = this.windows.get(id);
        if (!win) throw new TypeError(`Invalid window ID: ${id}`);
        return win;
    }

    renderApp() {
        this._ensureState("renderApp");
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
                    renderBuffer += pwrite(ln, dist, this.style.border(borders.vertical));
                }

                win.setBounds({
                    originColumn: originColumn,
                    originLine: 1,
                    width: dist - originColumn,
                    height: tHeight
                });

                dist += 1;
            } else {
                const height = tHeight - dividerCount;
                const originLine = dist;

                dist += win.fracHeight * height;

                renderBuffer += pwrite(
                    dist,
                    1,
                    this.style.border(borders.horizontal.repeat(tWidth))
                );

                win.setBounds({
                    originColumn: 1,
                    originLine: originLine,
                    width: tWidth,
                    height: dist - originLine
                });

                dist += 1;
            }

            win.render();
        }

        const lastWin = this.computed.at(-1)!;

        if (isVertical) {
            lastWin.setBounds({
                originColumn: dist,
                originLine: 1,
                width: tWidth - dist,
                height: tHeight
            });
        } else {
            lastWin.setBounds({
                originColumn: 1,
                originLine: dist,
                width: tWidth,
                height: tHeight - dist
            });
        }

        lastWin.render();
        term.write(renderBuffer);
    }

    isRunning() {
        return this.isActive;
    }

    async quit() {
        this._ensureState("quit");
        this.isActive = false;
        app = null;
        await $`tput rmcup`;
        process.stdout.write("\x1b[?25h");
        process.stdin.setRawMode(false);
    }

    _ensureState(method: string, id?: I) {
        if (!this.isRunning())
            throw new InvalidStateError(
                `Cannot call '${method}' on ${typeof id === "undefined" ? "app" : `window (id: ${id})`} after disposal`
            );
    }
}
