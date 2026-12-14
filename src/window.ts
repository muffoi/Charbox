import { digits, escapeCommandMap } from "./common/unicode";
import { pwrite, wrap } from "./common/utils";

export enum EscapeCommand {
    CursorHome
}

interface EscapeContext {
    isActive: boolean;
    ints: number[];
    intBuffer: string;
    textBuffer: string;
}

interface RenderOptions {
    scanEscapeSequences?: boolean;
}

type Writable = { write: (data: string) => void };

export class LiveWindow<I> {
    id: I;

    // fractional sizes (% of screen)
    fracWidth: number;
    fracHeight: number;

    // absolute sizes (n chars)
    abs?: {
        originLine: number;
        originColumn: number;
        width: number;
        height: number;
    };

    private buffer: string;
    private parent: Writable;

    constructor(parent: Writable, opts: { id: I; fracWidth: number; fracHeight: number }) {
        this.parent = parent;
        this.id = opts.id;
        this.fracWidth = opts.fracWidth;
        this.fracHeight = opts.fracHeight;
        this.buffer = "";
    }

    write(data: string) {
        this.buffer += data;
    }

    clear(data: string) {
        this.buffer = "";
    }

    render({ scanEscapeSequences }: RenderOptions = {}) {
        if (typeof this.abs !== "object")
            throw new TypeError(
                `Window ${this.id} has unspecified size. Run app.redrawApp() before redrawing individual windows.`
            );

        const wrapped = wrap(this.buffer, this.abs.width);
        const isEscScanEnabled = scanEscapeSequences ?? true;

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
                this.abs!.originLine + deltaLines,
                this.abs!.originColumn + deltaColumns,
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
                    if (isEscScanEnabled) {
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
                                        flushLine();
                                        deltaLines = escapeCtx.ints[0]! - 1;
                                        deltaColumns = escapeCtx.ints[1]! - 1;
                                    }
                                } else lineBuffer += escapeCtx.textBuffer + char;

                                escapeCtx.isActive = false;
                            }
                        } else lineBuffer += char;
                    } else lineBuffer += char;
            }
        }

        flushLine();
        this.parent.write(renderBuffer);
    }
}
