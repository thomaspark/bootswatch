'use strict';

const path = require('path');
const sass = require('sass');
const autoprefixer = require('autoprefixer');
const prefixCustomProperties = require('postcss-prefix-custom-properties');
const lightningcss = require('lightningcss');
const pkg = require('./package.json');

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
];

// Themes that have been ported to Bootstrap 6. `grunt swatch` only builds
// these; the rest still hold their Bootstrap 5 source until they are ported.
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
];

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
];

const DIST_DIR = 'dist/';
const DOCS_DEST = 'docs/6/';
const SASS_LOAD_PATHS = ['node_modules'];
let buildTheme = '';

module.exports = grunt => {
  grunt.loadNpmTasks('@lodder/grunt-postcss');
  grunt.loadNpmTasks('grunt-contrib-connect');
  grunt.loadNpmTasks('grunt-contrib-copy');
  grunt.loadNpmTasks('grunt-contrib-watch');
  grunt.loadNpmTasks('grunt-html');
  grunt.loadNpmTasks('grunt-shell');

  // Force use of Unix newlines
  grunt.util.linefeed = '\n';

  grunt.initConfig({
    copy: {
      vendor: {
        files: [{
          expand: true,
          cwd: 'node_modules/bootstrap-icons',
          src: ['font/**'],
          dest: 'docs/_vendor/bootstrap-icons/'
        }, {
          expand: true,
          cwd: 'node_modules/prismjs',
          src: ['prism.js', 'themes/prism-okaidia.css'],
          dest: 'docs/_vendor/prismjs/'
        }, {
          expand: true,
          cwd: 'node_modules/bootstrap',
          src: ['dist/**'],
          dest: 'docs/_vendor/bootstrap-6/'
        }]
      },
      css: {
        files: [{
          expand: true,
          cwd: 'dist',
          src: [
            '**/*.css',
            '**/*.scss',
            '**/*.map'
          ],
          dest: DOCS_DEST
        }]
      }
    },
    sass: {
      dist: {
        src: '',
        dest: ''
      },
      docs: {
        options: {
          style: 'compressed'
        },
        src: 'docs/_assets/scss/custom.scss',
        dest: 'docs/_assets/css/custom.min.css'
      }
    },
    postcss: {
      options: {
        processors: [
          autoprefixer({ cascade: false })
        ]
      },
      dist: {
        options: {
          processors: [
            // Bootstrap 6 writes unprefixed custom properties in Sass and adds
            // the `bs-` prefix here. Its JavaScript reads the prefixed names.
            prefixCustomProperties({
              prefix: 'bs-',
              ignore: [/^--bs-/]
            }),
            autoprefixer({ cascade: false })
          ]
        },
        src: [],
        dest: ''
      },
      docs: {
        src: 'docs/_assets/css/custom.min.css',
        dest: 'docs/_assets/css/custom.min.css'
      }
    },
    cssmin: {
      dist: {
        src: '',
        dest: ''
      }
    },
    htmllint: {
      options: {
        ignore: [
          /Attribute “autocomplete” is only allowed when the input type is.*/,
          // Newer HTML that Bootstrap 6 uses and the validator doesn't know yet
          /Attribute “name” not allowed on element “details” at this point\./,
          /Attribute “switch” not allowed on element “input” at this point\./,
          // The OTP inputs ask for a numeric keyboard; browsers without
          // support fall back to the default one
          /The “inputmode” attribute is not supported in all browsers\..*/
        ]
      },
      src: [
        'docs/**/*.html',
        '!docs/**/bower_components/**/*.html',
        '!docs/_vendor/**/*.html',
        '!docs/2/**/*.html',
        '!docs/3/**/*.html',
        '!docs/4/**/*.html'
      ]
    },
    connect: {
      options: {
        hostname: 'localhost',
        livereload: 35729,
        port: 3000,
        open: true
      },
      base: {
        options: {
          base: 'docs'
        }
      }
    },
    watch: {
      options: {
        livereload: '<%= connect.options.livereload %>',
        spawn: false
      },
      dev: {
        files: [
          'dist/*/_index.scss',
          'dist/*/_variables.scss',
          'dist/*/_bootswatch.scss'
        ],
        tasks: ['build', 'shell:csslint']
      }
    },
    shell: {  
      options: {
        stderr: false,
        failOnError: false
      },
      csslint: {
        command: 'stylelint "dist/**/*.scss"'
      }
    }
  });

  // Compile Sass with the modern API. Bootstrap 6 is loaded through the Sass
  // module system (`@use "bootstrap/scss/bootstrap"`), resolved from node_modules.
  grunt.registerMultiTask('sass', 'Compile Sass to CSS', function () {
    const options = this.options({
      style: 'expanded',
      banner: ''
    });

    this.files.forEach(file => {
      const [src] = file.src;

      if (!src) {
        grunt.fail.warn(`Sass source not found for ${file.dest}`);
        return;
      }

      try {
        const result = sass.compile(src, {
          style: options.style,
          loadPaths: SASS_LOAD_PATHS
        });

        grunt.file.write(file.dest, options.banner + result.css + '\n');
        grunt.log.writeln(`File ${file.dest} created.`);
      } catch (error) {
        grunt.fail.fatal(error.message);
      }
    });
  });

  // Minify with Lightning CSS, as Bootstrap 6 does. It understands the modern
  // CSS that v6 ships (cascade layers, light-dark(), relative colors).
  grunt.registerMultiTask('cssmin', 'Minify CSS', function () {
    this.files.forEach(file => {
      const [src] = file.src;
      const filename = path.basename(file.dest);

      const result = lightningcss.transform({
        filename,
        code: Buffer.from(grunt.file.read(src)),
        minify: true,
        sourceMap: true
      });

      grunt.file.write(file.dest, `${result.code}\n/*# sourceMappingURL=${filename}.map */\n`);
      grunt.file.write(`${file.dest}.map`, result.map);
      grunt.log.writeln(`File ${file.dest} created.`);
    });
  });

  grunt.registerTask('build', 'build a regular theme from scss', theme => {
    theme = theme ? theme : buildTheme;

    const themeDir = path.join(DIST_DIR, '/', theme);
    const isValidTheme = ['/_index.scss', '/_variables.scss', '/_bootswatch.scss']
      .every(file => grunt.file.exists(path.join(themeDir, file)));

    // cancel the build (without failing) if this directory is not a valid theme
    if (!isValidTheme) {
      grunt.log.writeln(`${theme} theme does not exist, or is not ported to Bootstrap 6 yet!`);
      return;
    }

    const sassSrc = path.join(themeDir, '/_index.scss');
    const cssDest = path.join(themeDir, '/bootstrap.css');
    const cssDestMin = path.join(themeDir, '/bootstrap.min.css');

    const banner = `/*!
 * Bootswatch v${pkg.version} (${pkg.homepage})
 * Theme: ${theme}
 * Copyright 2012-${new Date().getFullYear()} ${pkg.author}
 * Licensed under ${pkg.license}
 * Based on Bootstrap
*/
`;

    grunt.config.set('sass.dist', {
      options: {banner},
      src: sassSrc,
      dest: cssDest
    });
    grunt.config.set('postcss.dist.src', cssDest);
    grunt.config.set('postcss.dist.dest', cssDest);
    grunt.config.set('copy.css.files.0.cwd', themeDir);
    grunt.config.set('copy.css.files.0.dest', path.join(DOCS_DEST, theme));
    grunt.config.set('cssmin.dist', {
      src: cssDest,
      dest: cssDestMin
    });

    grunt.task.run([
      'sass:dist',
      'postcss:dist',
      'cssmin:dist',
      'copy:css'
    ]);
  });

  // Generate the home page, the help page, and the preview page of each
  // theme and of plain Bootstrap, from the templates in build/html/.
  grunt.registerTask('pages', 'build the site pages', () => {
    const template = grunt.file.read('build/html/preview.html');
    const navbarTemplate = grunt.file.read('build/html/_navbar.html');
    const api = grunt.file.readJSON('docs/api/6.json');
    const themes = api.themes.map(theme => ({
      name: theme.name,
      slug: theme.name.toLowerCase(),
      description: theme.description
    }));
    const colors = ['Primary', 'Accent', 'Secondary', 'Success', 'Info', 'Warning', 'Danger', 'Inverse']
      .map(name => ({name, slug: name.toLowerCase()}));
    const files = [
      ['bootstrap.css', 'bootstrap.min.css'],
      ['_index.scss', '_variables.scss', '_bootswatch.scss']
    ];
    const navbar = options => grunt.template.process(navbarTemplate, {
      data: Object.assign({
        themes,
        root: '../',
        scheme: 'light',
        logo: false,
        transparent: false,
        downloads: null,
        name: ''
      }, options)
    });
    const write = (dest, html) => {
      grunt.file.write(dest, html);
      grunt.log.writeln(`File ${dest} created.`);
    };

    const pages = themes
      .filter(theme => PORTED.includes(theme.slug))
      .map(theme => {
        const dir = `../6/${theme.slug}/`;

        return Object.assign({}, theme, {
          css: `${dir}bootstrap.css`,
          scheme: DARK.includes(theme.slug) ? 'dark' : 'light',
          downloads: files.map(group => group.map(file => ({label: file, href: dir + file})))
        });
      });

    pages.unshift({
      name: 'Default',
      slug: 'default',
      description: 'Basic Bootstrap',
      css: '../_vendor/bootstrap-6/dist/css/bootstrap.css',
      scheme: 'light',
      downloads: [
        ['bootstrap.css', 'bootstrap.min.css']
          .map(file => ({label: file, href: `../_vendor/bootstrap-6/dist/css/${file}`}))
      ]
    });

    pages.forEach(page => {
      const html = grunt.template.process(template, {
        data: Object.assign({themes, colors, navbar: navbar(page)}, page)
      });

      write(`docs/${page.slug}/index.html`, html);
    });

    write('docs/index.html', grunt.template.process(grunt.file.read('build/html/home.html'), {
      data: {
        themes,
        version: api.version,
        downloads: files,
        navbar: navbar({root: './', logo: true, transparent: true})
      }
    }));

    write('docs/help/index.html', grunt.template.process(grunt.file.read('build/html/help.html'), {
      data: {
        version: api.version,
        navbar: navbar({logo: true})
      }
    }));
  });

  grunt.registerTask('swatch', 'build a theme from scss ', theme => {
    // If no theme is passed, build all swatches
    theme = theme ? [theme] : SWATCHES.filter(t => PORTED.includes(t));

    theme.forEach(t => {
      grunt.task.run(`build:${t}`);
    });
  });

  grunt.event.on('watch', (action, filepath) => {
    const theme = path.basename(path.dirname(filepath));

    grunt.log.writeln(`${theme} changed...`);
    buildTheme = theme;
  });

  grunt.registerTask('default', ['connect', 'watch']);
  grunt.registerTask('vendor', 'copy:vendor');
  grunt.registerTask('docs-css', ['sass:docs', 'postcss:docs']);
  grunt.registerTask('docs', ['docs-css', 'vendor', 'pages']);
  grunt.registerTask('release', ['swatch', 'docs']);
};
