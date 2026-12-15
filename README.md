# Charbox [WIP]

Powerful windowing utility for building fullscreen TUI apps

> [!NOTE]
> The project currently relies on Bun-only APIs and <ins>will not run on Node.</ins>
> Compatibility is a priority to me and everything will be 100% compatible with both engines at full release.

## Features

1. Runs on alternate buffer
2. automatic cleanup with a simple function, `await App.quit()`
3. automatic redraw on window scale changes
4. built in horizontal/vertical flexbox windowing
5. accesible control flow functions and manual re-render
6. supports ANSI control flow sequences
7. styling customization

## Roadmap

- [x] Control flow functions
- [ ] In-class input handling
- [ ] Keyboard shortcuts
- [ ] Improved render performance
- [ ] Node.js support
- [ ] NPM package
- [ ] Sublayouts
- [ ] coming soon...

## Contributing

1. Clone with `git clone https://github.com/muffoi/Charbox.git`
2. Install dependencies
    ```bash
    cd Charbox
    bun install

    # Install deps for testing package
    cd test
    bun install
    ```

Development commands:

```bash
# Run test app, quit with Ctrl+C
cd test
bun start

# Format (in main directory)
bun fmt
```
