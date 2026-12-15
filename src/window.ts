import type { App } from "./app";
import {
    CharboxChar,
    CharboxCommand,
    charboxCommandMap,
    digits,
    EscapeCommand,
    escapeCommandMap,
    isReservedChar,
    MAX_UNICODE_INTEGER
} from "./common/unicode";
import { InvalidStateError, pwrite, wrap, type Writable } from "./common/utils";

interface EscapeContext {
    isActive: boolean;
    ints: number[];
    intBuffer: string;
    textBuffer: string;
}

export interface WindowConfig {
    commitOnRender: boolean;
    scanEscapeSequences: boolean;
    keepBareCarriage: boolean;
}

interface ConstructorOptions<I> {
    id: I;
    stream: NodeJS.WriteStream;
    fracWidth: number;
    fracHeight: number;
    config?: Partial<WindowConfig>;
}

interface TTYSubviewBounds {
    originLine: number;
    originColumn: number;
    width: number;
    height: number;
}

export enum ClearLineMode {
    AfterCursor,
    BeforeCursor,
    WholeLine
}

const defaultConfig: WindowConfig = {
    commitOnRender: true,
    scanEscapeSequences: true,
    keepBareCarriage: true
};

export class LiveWindow<I extends string | number> {
    private parentApp: App<I>;
    private parentStream: NodeJS.WriteStream;
    private config: WindowConfig;
    private writeBuffer: string;
    private frameBuffer: string;
    private bounds?: TTYSubviewBounds;

    readonly id: I;
    // fractional sizes (% of screen)
    readonly fracWidth: number;
    readonly fracHeight: number;

    constructor(app: App<I>, opts: ConstructorOptions<I>) {
        this.parentApp = app;
        this.parentStream = opts.stream;
        this.id = opts.id;
        this.fracWidth = opts.fracWidth;
        this.fracHeight = opts.fracHeight;
        this.config = {
            ...defaultConfig,
            ...(opts.config ?? {})
        };
        this.writeBuffer = "";
        this.frameBuffer = "";
    }

    write(data: string) {
        this.parentApp._ensureState("write", this.id);
        this.writeBuffer += data;
    }

    resetBuffer() {
        this.parentApp._ensureState("clear", this.id);
        this.writeBuffer = "";
    }

    commit() {
        this.parentApp._ensureState("commit", this.id);
        this.frameBuffer = this.writeBuffer;
    }

    cursorTo(x: number, y: number) {
        this.parentApp._ensureState("cursorTo", this.id);
        if (x > MAX_UNICODE_INTEGER || y > MAX_UNICODE_INTEGER)
            throw new RangeError(
                `Cannot set cursor position to (${x}, ${y}). Position exceeds the maximum limit (window ${this.id})`
            );
        this.writeBuffer += CharboxChar.MoveTo + String.fromCharCode(x) + String.fromCharCode(y);
    }

    clearLine(mode: ClearLineMode) {
        this.parentApp._ensureState("clearLine", this.id);
        this.writeBuffer += CharboxChar.Clear + String.fromCharCode(mode);
    }

    setBounds(bounds: TTYSubviewBounds) {
        this.parentApp._ensureState("setBounds", this.id);
        this.bounds = bounds;
    }

    render() {
        this.parentApp._ensureState("render", this.id);
        if (typeof this.bounds !== "object")
            throw new TypeError(
                `Window ${this.id} has unspecified size. Run app.redrawApp() before redrawing individual windows.`
            );

        if (this.config.commitOnRender) this.commit();

        const wrapped = wrap(this.frameBuffer, this.bounds.width, this.config.keepBareCarriage);

        let renderBuffer = "",
            lineBuffer = "";
        let deltaLines = 0,
            deltaColumns = 0;

        const escapeCtx: EscapeContext = {
            isActive: false,
            ints: [],
            intBuffer: "",
            textBuffer: ""
        };

        const that = this;

        const flushLine = () => {
            renderBuffer += pwrite(
                that.bounds!.originLine + deltaLines,
                that.bounds!.originColumn + deltaColumns,
                lineBuffer
            );
            lineBuffer = "";
        };

        const commands = {
            H(ln: number, col: number) {
                if (ln > 0 && ln <= that.bounds!.height && col > 0 && col <= that.bounds!.width) {
                    flushLine();
                    deltaLines = ln - 1;
                    deltaColumns = col - 1;
                }
            },
            /** Clear from cursor to the end */
            zeroK() {
                const width = Bun.stringWidth(lineBuffer);
                lineBuffer += " ".repeat(that.bounds!.width - width);
                flushLine();
                deltaColumns += width;
            },
            /** Clear from start to cursor */
            oneK() {
                const width = Bun.stringWidth(lineBuffer);
                const xOffset = deltaColumns + width;
                flushLine();
                deltaColumns = 0;
                lineBuffer = " ".repeat(xOffset);
            },
            /** Clear entire line (keep cursor) */
            twoK() {
                const width = Bun.stringWidth(lineBuffer);
                const xOffset = deltaColumns + width;
                flushLine();
                deltaColumns = 0;
                lineBuffer = " ".repeat(that.bounds!.width);
                flushLine();
                deltaColumns = xOffset;
            }
        } as const;

        for (let i = 0; i < wrapped.length; i++) {
            if (isReservedChar(wrapped.charCodeAt(i))) {
                const action = charboxCommandMap.get(wrapped[i]!);
                if (typeof action === "number") {
                    switch (action) {
                        case CharboxCommand.MoveTo:
                            commands.H(
                                wrapped.charCodeAt(i + 1) + 1,
                                wrapped.charCodeAt(i + 2) + 1
                            );
                            // skip x, y chars
                            i += 2;
                            break;
                        case CharboxCommand.Clear:
                            const mode = wrapped.charCodeAt(i + 1);

                            if (mode === 0) commands.zeroK();
                            else if (mode === 1) commands.oneK();
                            else if (mode === 2) commands.twoK();
                    }

                    continue;
                }
            }

            const char = wrapped[i]!;

            switch (char) {
                case "\n":
                    flushLine();
                    deltaColumns = 0;
                    deltaLines += 1;
                    escapeCtx.isActive = false;
                    break;

                case "\r":
                    flushLine();
                    deltaColumns = 0;
                    escapeCtx.isActive = false;
                    break;

                default:
                    if (this.config.scanEscapeSequences) {
                        if (char === "\x1b" && wrapped[i + 1] === "[") {
                            escapeCtx.isActive = true;
                            escapeCtx.ints = [];
                            escapeCtx.intBuffer = "";
                            escapeCtx.textBuffer = "\x1b[";
                            i++;
                        } else if (escapeCtx.isActive) {
                            if (digits.includes(char)) escapeCtx.intBuffer += char;
                            else {
                                escapeCtx.ints.push(parseInt(escapeCtx.intBuffer));
                                escapeCtx.textBuffer += escapeCtx.intBuffer;
                                escapeCtx.intBuffer = "";

                                if (char === ";") {
                                    escapeCtx.textBuffer += ";";
                                    break;
                                }

                                const commmand = escapeCommandMap.get(char);

                                if (typeof commmand === "number") {
                                    if (
                                        commmand === EscapeCommand.CursorHome &&
                                        escapeCtx.ints.length === 2
                                    )
                                        commands.H(...(escapeCtx.ints as [number, number]));

                                    if (
                                        commmand === EscapeCommand.ClearLine &&
                                        escapeCtx.ints.length < 2
                                    ) {
                                        const [mode] = escapeCtx.ints;

                                        if (!mode) commands.zeroK();
                                        else if (mode === 1) commands.oneK();
                                        else if (mode === 2) commands.twoK();
                                    }
                                } else lineBuffer += escapeCtx.textBuffer + char;

                                escapeCtx.isActive = false;
                            }
                        } else lineBuffer += char;
                    } else lineBuffer += char;
            }
        }

        flushLine();
        this.parentStream.write(renderBuffer);

        // if (this.id === 2) {
        //     Bun.write("test3.json", JSON.stringify(wrapped)); // test
        //     Bun.write("test2.json", JSON.stringify(renderBuffer)); // test
        // }
    }
}
