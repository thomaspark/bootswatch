#!/usr/bin/env node

// Builds the Bootswatch themes and the docs site.
//
//   node build/build.mjs swatch [theme...]  build every ported theme, or the ones named
//   node build/build.mjs docs               build the docs CSS, vendor files and pages
//   node build/build.mjs docs-css           build only the docs CSS
//   node build/build.mjs vendor             copy only the vendor files into docs/_vendor/
//   node build/build.mjs pages              build only the pages from build/html/
//   node build/build.mjs release            swatch, then docs
//   node build/build.mjs serve              serve docs/ on http://localhost:3000, rebuild
//                                           a theme when its Sass changes, and reload

import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import autoprefixer from 'autoprefixer'
import { transform } from 'lightningcss'
import template from 'lodash/template.js'
import postcss from 'postcss'
import prefixCustomProperties from 'postcss-prefix-custom-properties'
import * as sass from 'sass'
import stylelint from 'stylelint'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = readJson('package.json')

const SWATCHES = [
  'brite',
  'cerulean',
  'cosmo',
  'cyborg',
  'darkly',
  'flatly',
  'journal',
  'litera',
  'lumen',
  'lux',
  'materia',
  'minty',
  'morph',
  'pulse',
  'quartz',
  'sandstone',
  'simplex',
  'sketchy',
  'slate',
  'solar',
  'spacelab',
  'superhero',
  'united',
  'vapor',
  'versa',
  'yeti',
  'zephyr'
]

// Themes that have been ported to Bootstrap 6. `swatch` only builds these;
// the rest still hold their Bootstrap 5 source until they are ported.
const PORTED = [
  'brite',
  'cerulean',
  'cosmo',
  'cyborg',
  'darkly',
  'flatly',
  'journal',
  'litera',
  'lumen',
  'lux',
  'materia',
  'minty',
  'morph',
  'pulse',
  'quartz',
  'sandstone',
  'simplex',
  'sketchy',
  'slate',
  'solar',
  'spacelab',
  'superhero',
  'united',
  'vapor',
  'versa',
  'yeti',
  'zephyr'
]

// Ported themes that are dark by design. Their preview pages use the dark
// color scheme for menus that open from the navbar.
const DARK = [
  'cyborg',
  'darkly',
  'quartz',
  'slate',
  'solar',
  'superhero',
  'vapor'
]

const DIST_DIR = 'dist'
const DOCS_DEST = 'docs/6'
const SASS_LOAD_PATHS = [path.join(ROOT, 'node_modules')]
const THEME_FILES = ['_index.scss', '_variables.scss', '_bootswatch.scss']

// Bootstrap 6 writes unprefixed custom properties in Sass and adds the `bs-`
// prefix in PostCSS. Its JavaScript reads the prefixed names.
const themePostcss = postcss([
  prefixCustomProperties({ prefix: 'bs-', ignore: [/^--bs-/] }),
  autoprefixer({ cascade: false })
])
const docsPostcss = postcss([autoprefixer({ cascade: false })])

// Helpers. Paths are relative to the repository root, and every file is
// written with Unix newlines.
function resolve(file) {
  return path.join(ROOT, file)
}

function read(file) {
  return fs.readFileSync(resolve(file), 'utf8')
}

function readJson(file) {
  return JSON.parse(read(file))
}

function write(file, contents) {
  fs.mkdirSync(path.dirname(resolve(file)), { recursive: true })
  fs.writeFileSync(resolve(file), contents)
  console.log(`File ${file} created.`)
}

function copyDir(src, dest, filter = () => true) {
  for (const entry of fs.readdirSync(resolve(src), { withFileTypes: true })) {
    const from = path.posix.join(src, entry.name)
    const to = path.posix.join(dest, entry.name)

    if (entry.isDirectory()) {
      copyDir(from, to, filter)
    } else if (filter(entry.name)) {
      fs.mkdirSync(resolve(dest), { recursive: true })
      // Copy the contents only, as Grunt did: copyFileSync would also copy the
      // file mode, and some theme sources are executable
      fs.writeFileSync(resolve(to), fs.readFileSync(resolve(from)))
    }
  }
}

function render(file, data) {
  return template(read(file))(data).replace(/\r\n?/g, '\n')
}

// Compile Sass with the modern API. Bootstrap 6 is loaded through the Sass
// module system (`@use "bootstrap/scss/bootstrap"`), resolved from node_modules.
function compileSass(src, style = 'expanded') {
  return sass.compile(resolve(src), { style, loadPaths: SASS_LOAD_PATHS }).css
}

// Minify with Lightning CSS, as Bootstrap 6 does. It understands the modern
// CSS that v6 ships (cascade layers, light-dark(), relative colors).
function minify(src, dest) {
  const filename = path.basename(dest)
  const { code, map } = transform({
    filename,
    code: Buffer.from(read(src)),
    minify: true,
    sourceMap: true
  })

  write(dest, `${code}\n/*# sourceMappingURL=${filename}.map */\n`)
  write(`${dest}.map`, map)
}

async function buildTheme(theme) {
  const themeDir = path.posix.join(DIST_DIR, theme)

  // Skip (without failing) a directory that isn't a theme
  if (!THEME_FILES.every(file => fs.existsSync(resolve(path.posix.join(themeDir, file))))) {
    console.log(`${theme} theme does not exist, or is not ported to Bootstrap 6 yet!`)
    return
  }

  const cssDest = path.posix.join(themeDir, 'bootstrap.css')
  const banner = `/*!
 * Bootswatch v${pkg.version} (${pkg.homepage})
 * Theme: ${theme}
 * Copyright 2012-${new Date().getFullYear()} ${pkg.author}
 * Licensed under ${pkg.license}
 * Based on Bootstrap
*/
`

  const css = `${banner}${compileSass(path.posix.join(themeDir, '_index.scss'))}\n`
  const { css: prefixed } = await themePostcss.process(css, { from: undefined })
  write(cssDest, prefixed)
  minify(cssDest, path.posix.join(themeDir, 'bootstrap.min.css'))

  copyDir(themeDir, path.posix.join(DOCS_DEST, theme), file => /\.(css|scss|map)$/.test(file))
}

async function swatch(themes = []) {
  // If no theme is passed, build all ported swatches
  for (const theme of themes.length > 0 ? themes : SWATCHES.filter(t => PORTED.includes(t))) {
    await buildTheme(theme) // eslint-disable-line no-await-in-loop
  }
}

async function docsCss() {
  const dest = 'docs/_assets/css/custom.min.css'
  const { css } = await docsPostcss.process(`${compileSass('docs/_assets/scss/custom.scss', 'compressed')}\n`, { from: undefined })
  write(dest, css)
}

function vendor() {
  copyDir('node_modules/bootstrap-icons/font', 'docs/_vendor/bootstrap-icons/font')
  fs.mkdirSync(resolve('docs/_vendor/prismjs/themes'), { recursive: true })
  fs.copyFileSync(resolve('node_modules/prismjs/prism.js'), resolve('docs/_vendor/prismjs/prism.js'))
  fs.copyFileSync(resolve('node_modules/prismjs/themes/prism-okaidia.css'), resolve('docs/_vendor/prismjs/themes/prism-okaidia.css'))
  copyDir('node_modules/bootstrap/dist', 'docs/_vendor/bootstrap-6/dist')
  console.log('Vendor files copied.')
}

// Generate the home page, the help page, and the preview page of each theme
// and of plain Bootstrap, from the templates in build/html/.
function pages() {
  const api = readJson('docs/api/6.json')
  const themes = api.themes.map(theme => ({
    name: theme.name,
    slug: theme.name.toLowerCase(),
    description: theme.description
  }))
  const colors = ['Primary', 'Accent', 'Secondary', 'Success', 'Info', 'Warning', 'Danger', 'Inverse']
    .map(name => ({ name, slug: name.toLowerCase() }))
  const files = [
    ['bootstrap.css', 'bootstrap.min.css'],
    ['_index.scss', '_variables.scss', '_bootswatch.scss']
  ]
  const navbar = options => render('build/html/_navbar.html', {
    themes,
    root: '../',
    scheme: 'light',
    logo: false,
    transparent: false,
    downloads: null,
    name: '',
    ...options
  })

  const previews = themes
    .filter(theme => PORTED.includes(theme.slug))
    .map(theme => {
      const dir = `../6/${theme.slug}/`

      return {
        ...theme,
        css: `${dir}bootstrap.css`,
        scheme: DARK.includes(theme.slug) ? 'dark' : 'light',
        downloads: files.map(group => group.map(file => ({ label: file, href: dir + file })))
      }
    })

  previews.unshift({
    name: 'Default',
    slug: 'default',
    description: 'Basic Bootstrap',
    css: '../_vendor/bootstrap-6/dist/css/bootstrap.css',
    scheme: 'light',
    downloads: [
      ['bootstrap.css', 'bootstrap.min.css']
        .map(file => ({ label: file, href: `../_vendor/bootstrap-6/dist/css/${file}` }))
    ]
  })

  for (const page of previews) {
    write(`docs/${page.slug}/index.html`, render('build/html/preview.html', {
      themes,
      colors,
      navbar: navbar(page),
      ...page
    }))
  }

  write('docs/index.html', render('build/html/home.html', {
    themes,
    version: api.version,
    downloads: files,
    navbar: navbar({ root: './', logo: true, transparent: true })
  }))

  write('docs/help/index.html', render('build/html/help.html', {
    version: api.version,
    navbar: navbar({ logo: true })
  }))
}

async function docs() {
  await docsCss()
  vendor()
  pages()
}

async function lintSass() {
  const { report } = await stylelint.lint({ files: 'dist/**/*.scss', cwd: ROOT, formatter: 'string' })

  if (report) {
    console.log(report)
  }
}

const MIME_TYPES = {
  '.css': 'text/css',
  '.gif': 'image/gif',
  '.html': 'text/html',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.map': 'application/json',
  '.png': 'image/png',
  '.scss': 'text/plain',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
}

// Reloads the page when the server sends a `reload` event.
const RELOAD_SCRIPT = '<script>new EventSource("/__reload").addEventListener("reload", () => location.reload())</script>'

// Serve docs/, rebuild a theme when its Sass changes, lint the Sass, and
// reload the open pages.
function serve(port = 3000) {
  const docsDir = resolve('docs')
  const clients = new Set()

  http.createServer((request, response) => {
    let url

    // A malformed escape such as %E0%A4%A would otherwise throw and stop the server
    try {
      url = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
    } catch {
      response.writeHead(400).end('Bad request')
      return
    }

    if (url === '/__reload') {
      response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' })
      response.write('\n')
      clients.add(response)
      request.on('close', () => clients.delete(response))
      return
    }

    let file = path.join(docsDir, url)

    if (file !== docsDir && !file.startsWith(docsDir + path.sep)) {
      response.writeHead(403).end()
      return
    }

    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!url.endsWith('/')) {
        response.writeHead(301, { Location: `${url}/` }).end()
        return
      }

      file = path.join(file, 'index.html')
    }

    fs.readFile(file, (error, data) => {
      if (error) {
        response.writeHead(404).end('Not found')
        return
      }

      const type = MIME_TYPES[path.extname(file)] ?? 'application/octet-stream'
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' })
      response.end(type === 'text/html' ? data.toString().replace('</body>', `${RELOAD_SCRIPT}</body>`) : data)
    })
  }).listen(port, 'localhost', () => console.log(`Serving docs/ on http://localhost:${port}/`))

  const pending = new Map()

  fs.watch(resolve(DIST_DIR), { recursive: true }, (event, filename) => {
    const [theme, file] = (filename ?? '').split(/[/\\]/)

    if (!THEME_FILES.includes(file)) {
      return
    }

    // Editors often write a file more than once; build once they're done
    clearTimeout(pending.get(theme))
    pending.set(theme, setTimeout(async () => {
      console.log(`${theme} changed...`)

      try {
        await buildTheme(theme)
        await lintSass()

        for (const client of clients) {
          client.write('event: reload\ndata:\n\n')
        }
      } catch (error) {
        console.error(error.message)
      }
    }, 100))
  })

  console.log(`Watching ${DIST_DIR}/*/{${THEME_FILES.join(',')}}...`)
}

const TASKS = {
  swatch,
  docs,
  'docs-css': docsCss,
  vendor,
  pages,
  async release() {
    await swatch()
    await docs()
  },
  serve() {
    serve()
  }
}

const [task, ...args] = process.argv.slice(2)

if (!Object.hasOwn(TASKS, task)) {
  console.error(`Usage: node build/build.mjs <${Object.keys(TASKS).join('|')}> [theme...]`)
  process.exit(1)
}

try {
  await TASKS[task](args)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
