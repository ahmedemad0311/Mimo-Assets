# Mimo Online Compiler

A real online compiler in the browser: JavaScript runs on the browser's own engine, Python runs on Pyodide's full CPython build, and HTML with CSS gets a live preview. Every error comes back with the line it came from.

**Category:** Tools · **Live:** [Mimo-Assets/Projects2060/batch-z/mimo-compiler/](https://ahmedemad0311.github.io/Mimo-Assets/Projects2060/batch-z/mimo-compiler/)

> مترجم أونلاين حقيقي: جافاسكريبت بتشتغل على محرك المتصفح نفسه، بايثون كامل بيشتغل عن طريق Pyodide، وصفحة HTML و CSS بتتعرض في معاينة مباشرة. أي غلطة بترجعلك بالسطر اللي جاية منه.

Three languages, one page, everything client-side:

- **JavaScript** runs in a Web Worker on the browser's own engine. console.log output is captured, a thrown error is reported with its line and column (the worker shim's own lines are subtracted so the number matches the editor), and a runaway loop is stopped after six seconds.
- **Python** runs on Pyodide 0.29.5 loaded from jsDelivr: a full CPython compiled to WebAssembly. Output is captured through an io.StringIO harness and any traceback is mapped back to the line in the editor.
- **HTML + CSS** renders in a sandboxed iframe with a live preview, and the page's own console messages are piped into the output pane.

Arabic interface, dark red palette taken from the portfolio, line-numbered editor, Ctrl+Enter to run, sound effects with a mute toggle.

Built with plain HTML, CSS and JavaScript: no frameworks, no build step. Part of [Mimo](https://ahmedemad0311.github.io/Ahmed-Qunana-Portfolio/), 350 live web projects by [Ahmed Qunana](https://github.com/ahmedemad0311).
