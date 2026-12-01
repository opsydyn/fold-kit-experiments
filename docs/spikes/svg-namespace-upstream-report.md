# Upstream report: SVG `title` and `desc` created as HTML

A draft issue for [Effect UI](https://github.com/Effect-TS/ui), written on 30 November
2026 and not yet posted. This repository carries the fix as a Bun patch
([roadmap](https://github.com/opsydyn/fold-kit-experiments/blob/main/EFFECT-UI-ROADMAP.md)).
Post the text below the line as the issue, with this title:

> `title`, `desc` and `a` created inside an `svg` after hydration are HTML elements

The code it quotes was checked against upstream's main branch at `d4a95d4` the same day,
and reads the same there as at `6679263`.

On 1 December Effect UI moved into the [Effect repository](https://github.com/Effect-TS/effect)
as `effect/ui`, so the issue belongs there now. The two files are
`packages/effect/src/ui/html/internal/elements.ts` and `dom.ts`, and at `ef7b55e` they
still read as quoted. Change the paths and the version line in the text before posting.

---

**Version:** `@effect/ui` at `6679263` (pkg.pr.new snapshot); the same code is on main at `d4a95d4`

**What happens**

The browser host picks an element's namespace from its tag name alone:

```ts
// packages/ui/src/html/internal/dom.ts
createElement(tag) {
  if (svgTagSet.has(tag)) return document.createElementNS(SVG, tag)
  const element = document.createElement(tag)
  ...
```

`svgTags` (packages/ui/src/html/internal/elements.ts) lists 25 names. `title`, `desc` and
`a` are not among them, and `title` and `a` cannot simply be added, because they are HTML
names too. So an `h.el('title')` or `h.el('desc')` rendered as a child of an `svg` on the
client is created with `document.createElement` and lands in the XHTML namespace.

A server-rendered `<svg><title>…</title></svg>` is parsed by the browser and is correct,
so the fault shows only for nodes created after hydration: a chart added from a button,
or one whose title appears on a later render.

**Why it matters**

An HTML `title` element inside an `svg` is not the graphic's accessible name, and an HTML
`desc` is not its description. Both render nothing and are ignored by assistive
technology, so a chart added on the client loses its name.

**Reproduction** (a sketch of the shape; the failing case we ran is the chart added on our comparison page)

```ts
const Chart = Html.component({ name: 'Chart', model: Schema.Boolean, message: Schema.String }).make(
  {
    init: () => false,
    update: () => true,
    view: (h, shown) =>
      h.div.children(
        h.button.on('click', 'show').children('show'),
        shown
          ? new Html.Element('svg').children(
              h.el('title').children('Sales by month'),
              h.el('desc').children('Twelve bars'),
            )
          : null,
      ),
  },
);
```

Click the button, then:

```js
document.querySelector('svg title').namespaceURI;
// "http://www.w3.org/1999/xhtml"   expected "http://www.w3.org/2000/svg"
```

**Expected**

An element created as a child of an SVG element (outside a `foreignObject`) is created
in the SVG namespace.

**A fix we carry**

We patch the renderer so the host's `createElement` also receives the node the new
element is going into, and uses its namespace when that node is an SVG element other
than `foreignObject`. Since #681 `createElement` takes `(tag, props)`, so the receiving
node is a third argument in our patch. Happy to open a pull request with it and a
browser test if that direction suits.

**Checked in**

Chromium, Firefox and WebKit, with our patch: `apps/web/e2e/svg-namespace.spec.ts` passes in
all three. With the patch reversed it fails in Chromium, where the added chart's `title`
is in the XHTML namespace.
