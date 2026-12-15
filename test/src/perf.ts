export function benchSync(fn: () => void): string {
    const start = Bun.nanoseconds();
    fn();
    const end = Bun.nanoseconds();

    return formatNs(end - start);
}

export function formatNs(nanoseconds: number): string {
    if (nanoseconds >= 1_000_000) return `${(nanoseconds / 1_000_000).toFixed(2)} ms`;
    else if (nanoseconds >= 1_000) return `${(nanoseconds / 1_000).toFixed(1)} μs`;
    else return `${nanoseconds.toFixed(1)} ns`;
}
