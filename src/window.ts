import type { App } from "./app";
import { digits, escapeCommandMap } from "./common/unicode";
import { InvalidStateError, pwrite, wrap, type Writable } from "./common/utils";

export enum EscapeCommand {
    CursorHome
}

interface EscapeContext {
    isActive: boolean;
    ints: number[];
    intBuffer: string;
    textBuffer: string;
}

interface WindowConfig {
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

    clear() {
        this.parentApp._ensureState("clear", this.id);
        this.writeBuffer = "";
    }

    commit() {
        this.parentApp._ensureState("commit", this.id);
        this.frameBuffer = this.writeBuffer;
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

        // test
        Bun.write("text.json", JSON.stringify(wrapped));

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

        const flushLine = function (this: LiveWindow<I>) {
            renderBuffer += pwrite(
                this.bounds!.originLine + deltaLines,
                this.bounds!.originColumn + deltaColumns,
                lineBuffer
            );
            lineBuffer = "";
        }.bind(this);

        for (let i = 0; i < wrapped.length; i++) {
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
                                    ) {
                                        const [ln, col] = escapeCtx.ints as [number, number];
                                        if (
                                            ln > 0 &&
                                            ln <= this.bounds.height &&
                                            col > 0 &&
                                            col <= this.bounds.width
                                        ) {
                                            flushLine();
                                            deltaLines = ln - 1;
                                            deltaColumns = ln - 1;
                                        }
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
    }
}
