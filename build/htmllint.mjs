#!/usr/bin/env node

// Validates the docs pages with the Nu Html Checker (vnu.jar, needs Java).

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import vnu from 'vnu-jar'

const DOCS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../docs')

// Vendor files and the sites of Bootstrap 2 to 4 aren't checked
const SKIP = new Set(['_vendor', 'bower_components', '2', '3', '4'])

const IGNORE = [
  'Attribute “autocomplete” is only allowed when the input type is.*',
  // Newer HTML that Bootstrap 6 uses and the validator doesn't know yet
  'Attribute “name” not allowed on element “details” at this point\\.',
  'Attribute “switch” not allowed on element “input” at this point\\.',
  // The OTP inputs ask for a numeric keyboard; browsers without
  // support fall back to the default one
  'The “inputmode” attribute is not supported in all browsers\\..*'
]

function findHtml(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      return SKIP.has(entry.name) && (dir === DOCS_DIR || entry.name === 'bower_components') ? [] : findHtml(file)
    }

    return entry.name.endsWith('.html') ? [file] : []
  })
}

const files = findHtml(DOCS_DIR)

const args = [
  '-jar', vnu,
  '--Werror',
  '--filterpattern', `(${IGNORE.join('|')})`,
  ...files
]

spawn('java', args, { stdio: 'inherit' }).on('exit', code => {
  if (code === 0) {
    console.log(`${files.length} files checked, no errors.`)
  }

  process.exitCode = code ?? 1
})
