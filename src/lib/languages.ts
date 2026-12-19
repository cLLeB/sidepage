// Which language each kind of source, configuration and text file is written in, by its ending (or its whole name,
// for files such as Makefile), as highlight.js names it. Only this table is part of the app; the rules for colouring
// each language are fetched the first time a file in it is opened (see viewers/CodeView.tsx).
const BY_LANGUAGE: Record<string, string[]> = {
  '1c': ['bsl', 'os'], abnf: ['abnf'], accesslog: ['access_log'], actionscript: ['as', 'actionscript'], ada: ['ada', 'adb', 'ads'],
  angelscript: ['angelscript'], apache: ['htaccess', 'apacheconf'], applescript: ['applescript', 'scpt'], arduino: ['ino', 'pde'],
  armasm: ['s', 'arm'], asciidoc: ['adoc', 'asciidoc', 'asc'], autohotkey: ['ahk'], autoit: ['au3'], avrasm: ['avrasm'], awk: ['awk', 'gawk'],
  bash: ['sh', 'bash', 'zsh', 'ksh', 'fish', 'bashrc', 'zshrc', 'profile', 'bash_profile', 'bash_aliases', 'zprofile', 'command'],
  basic: ['bas', 'vb6'], bnf: ['bnf'], brainfuck: ['bf', 'b'], c: ['c', 'h', 'i'], capnproto: ['capnp'], ceylon: ['ceylon'], clojure: ['clj', 'cljs', 'cljc', 'edn'],
  cmake: ['cmake'], coffeescript: ['coffee', 'cson', 'iced'], coq: ['coq'], cpp: ['cpp', 'cc', 'cxx', 'c++', 'hpp', 'hh', 'hxx', 'h++', 'ipp', 'tpp', 'cu', 'cuh'],
  crystal: ['cr'], csharp: ['cs', 'csx', 'cake'], css: ['css'], d: ['d', 'di'], dart: ['dart'], delphi: ['pas', 'pp', 'dpr', 'dpk', 'lpr', 'dfm', 'lfm'],
  diff: ['diff', 'patch', 'rej'], django: ['jinja', 'jinja2', 'j2', 'djhtml'], dns: ['zone', 'bind'], dockerfile: ['dockerfile', 'containerfile'],
  dos: ['bat', 'cmd', 'btm'], dts: ['dtsi', 'overlay'], ebnf: ['ebnf'], elixir: ['ex', 'exs', 'eex', 'heex', 'leex'], elm: ['elm'], erb: ['erb', 'rhtml'],
  erlang: ['erl', 'hrl', 'escript'], fortran: ['f', 'for', 'f77', 'f90', 'f95', 'f03', 'f08', 'fpp'], fsharp: ['fs', 'fsi', 'fsx', 'fsscript'],
  gams: ['gms'], gauss: ['gss'], gcode: ['gcode', 'nc', 'ngc', 'tap', 'gco'], gherkin: ['feature'], glsl: ['glsl', 'vert', 'frag', 'geom', 'comp', 'tesc', 'tese', 'vs', 'fs.glsl', 'shader', 'hlsl', 'fx', 'wgsl'],
  go: ['go'], golo: ['golo'], gradle: ['gradle'], graphql: ['graphql', 'gql', 'graphqls'], groovy: ['groovy', 'gvy', 'gy', 'gsh', 'jenkinsfile'],
  haml: ['haml'], handlebars: ['hbs', 'handlebars', 'mustache'], haskell: ['hs', 'lhs', 'hsc'], haxe: ['hx', 'hxml'], http: ['http', 'rest'],
  hy: ['hy'], inform7: ['ni', 'i7x'], ini: ['ini', 'cfg', 'conf', 'cnf', 'inf', 'reg', 'desktop', 'service', 'editorconfig', 'gitconfig', 'npmrc', 'pylintrc', 'flake8', 'url', 'prefs', 'properties.ini', 'lnk.ini', 'cfg.ini'],
  java: ['java', 'jav', 'jsp'], javascript: ['js', 'mjs', 'cjs', 'jsx', 'es6', 'jsm', 'gs', 'jscad'], json: ['json', 'json5', 'jsonc', 'webmanifest', 'har', 'geojsonl', 'babelrc', 'eslintrc', 'prettierrc', 'jshintrc', 'lock', 'map', 'avsc', 'gltf.json', 'ipynb.json'],
  julia: ['jl'], kotlin: ['kt', 'kts', 'ktm'], lasso: ['lasso'], latex: ['sty', 'cls', 'dtx', 'ins', 'ltx', 'bbx', 'cbx'], ldif: ['ldif'], leaf: ['leaf'], less: ['less'],
  lisp: ['lisp', 'lsp', 'cl', 'el', 'asd', 'fasl'], livescript: ['ls'], llvm: ['ll'], lsl: ['lsl'], lua: ['lua', 'luau', 'rockspec', 'p8'],
  makefile: ['mk', 'mak', 'make', 'makefile', 'gnumakefile', 'mkfile'], markdown: ['mdx', 'mdown', 'mkd', 'mkdn', 'mdwn', 'ronn', 'rmd', 'qmd', 'livemd'],
  mathematica: ['nb', 'wl', 'wls', 'mt'], matlab: ['m', 'mlx_src'], maxima: ['mac', 'wxm'], mel: ['mel'], mercury: ['mercury'], mipsasm: ['mips'], mizar: ['miz'],
  monkey: ['monkey'], moonscript: ['moon'], n1ql: ['n1ql'], nestedtext: ['nt'], nginx: ['nginx', 'nginxconf'], nim: ['nim', 'nims', 'nimble'], nix: ['nix'],
  nsis: ['nsi', 'nsh'], objectivec: ['mm'], ocaml: ['ml', 'mli', 'mll', 'mly'], openscad: ['scad'], oxygene: ['oxygene'], parser3: ['p3'],
  perl: ['pl', 'pm', 'pod', 't', 'psgi', 'cgi'], pf: ['pf'], pgsql: ['pgsql', 'psql'], php: ['php', 'php3', 'php4', 'php5', 'php7', 'phps', 'phpt', 'phtml', 'inc'],
  plaintext: ['txt', 'text', 'log', 'out', 'err', 'nfo', 'diz', 'me', '1st', 'readme', 'license', 'licence', 'copying', 'authors', 'changelog', 'todo', 'gitignore', 'dockerignore', 'npmignore', 'gitattributes', 'gitmodules', 'eslintignore', 'prettierignore', 'nvmrc', 'tool-versions', 'csv.txt', 'list', 'lst', 'srt.txt'],
  pony: ['pony'], powershell: ['ps1', 'psm1', 'psd1', 'ps1xml'], processing: ['pde.processing'], prolog: ['pro', 'prolog', 'plg'], properties: ['properties', 'env', 'envrc', 'flaskenv'],
  protobuf: ['proto'], puppet: ['puppet', 'epp'], purebasic: ['pb', 'pbi'], python: ['py', 'pyw', 'pyi', 'pyx', 'pxd', 'ipy', 'rpy', 'gyp', 'wsgi', 'bzl', 'star', 'sconstruct', 'sconscript', 'pythonrc'],
  q: ['q', 'k'], qml: ['qml', 'qbs'], r: ['r', 'rprofile', 'rhistory'], reasonml: ['re', 'rei'], rib: ['rib'], roboconf: ['graph', 'instances'],
  routeros: ['rsc'], rsl: ['rsl'], ruby: ['rb', 'rbw', 'rake', 'gemspec', 'podspec', 'thor', 'jbuilder', 'rabl', 'ru', 'gemfile', 'rakefile', 'podfile', 'vagrantfile', 'brewfile', 'fastfile', 'guardfile', 'capfile'],
  rust: ['rs', 'rlib'], sas: ['sas'], scala: ['scala', 'sc', 'sbt'], scheme: ['scm', 'ss', 'sld', 'sls', 'rkt', 'rktl'], scilab: ['sci', 'sce'], scss: ['scss', 'sass'],
  smali: ['smali'], smalltalk: ['st', 'cs.st'], sml: ['sml', 'sig', 'fun'], sqf: ['sqf'], sql: ['sql', 'ddl', 'dml', 'hql', 'cql', 'prc', 'udf', 'viw', 'tab.sql', 'mysql'],
  stan: ['stan'], stata: ['do', 'ado'], step21: ['p21'], stylus: ['styl'], subunit: ['subunit'], swift: ['swift'], tap: ['taptest'], tcl: ['tcl', 'tk', 'itcl', 'exp'],
  thrift: ['thrift'], twig: ['twig'], typescript: ['ts', 'tsx', 'mts', 'cts'], vala: ['vala', 'vapi'], vbnet: ['vb', 'vbs.net'], vbscript: ['vbs', 'vbe', 'wsf', 'bas.vbs'],
  verilog: ['v', 'sv', 'svh', 'vh'], vhdl: ['vhd', 'vhdl', 'vho', 'vht'], vim: ['vim', 'vimrc', 'gvimrc', 'exrc'], wasm: ['wat', 'wast'], wren: ['wren'], x86asm: ['asm', 'nasm', 'yasm', 'inc.asm', 'a51'],
  xml: ['xml', 'xsd', 'xsl', 'xslt', 'xaml', 'svg.xml', 'rss', 'atom', 'plist', 'csproj', 'vbproj', 'fsproj', 'vcxproj', 'props', 'targets', 'nuspec', 'resx', 'config', 'manifest', 'wsdl', 'xul', 'kml.xml', 'xliff', 'xlf', 'tmx', 'storyboard', 'xib', 'wxs', 'wxi', 'pom', 'iml', 'sln.xml', 'jnlp', 'ui', 'glade', 'mxml', 'sitemap', 'xhtml', 'xht', 'svgz.xml', 'gpx.xml', 'opf', 'ncx', 'xspf', 'rdf', 'owl', 'nfo.xml', 'dita', 'ditamap', 'docbook', 'fo', 'xmi', 'graphml', 'gexf', 'mathml', 'mml', 'x3d', 'dae.xml', 'vcproj', 'tld', 'fxml'],
  xquery: ['xq', 'xql', 'xqm', 'xquery', 'xqy'], yaml: ['yaml', 'yml', 'clang-format', 'clang-tidy', 'gemrc', 'condarc', 'yamllint', 'sublime-syntax'], zephir: ['zep'],
  toml: ['toml', 'pipfile', 'cargo'], hcl: ['tf', 'tfvars', 'hcl', 'nomad'], solidity: ['sol'], zig: ['zig'], 'objectivec-h': [],
}
// Added later: frameworks, templates, game engines, infrastructure, circuits, mainframes and plain formats for writing.
const MORE: [string, string[]][] = [
  ['xml', ['vue', 'svelte', 'astro', 'axaml', 'cshtml', 'razor', 'aspx', 'ascx', 'master', 'cfm', 'cfml', 'jspx', 'tei', 'acsm', 'kdenlive', 'mlt', 'slnx', 'vsixmanifest', 'wixproj', 'xacro', 'urdf', 'gir', 'xcscheme', 'scxml', 'cdxml', 'sbml', 'pnml', 'jrxml', 'pubxml', 'settings', 'filters', 'natvis', 'ruleset', 'wxml', 'axml', 'gladep', 'sch', 'brd']],
  ['css', ['pcss', 'postcss', 'wxss', 'acss']],
  ['javascript', ['ejs', 'pac', 'sjs', 'cjsx', 'jsonnet', 'libsonnet']],
  ['json', ['jsonld', 'sarif', 'code-workspace', 'swcrc', 'tfstate', 'mcmeta', 'uproject', 'uplugin', 'lottie', 'kicad_pro', 'arb', 'webapp']],
  ['typescript', ['ets']],
  ['php', ['hhi', 'hack', 'blade']],
  ['django', ['tpl', 'latte', 'liquid', 'njk', 'nunjucks', 'tera', 'gotmpl', 'tmpl']],
  ['ini', ['timer', 'socket', 'mount', 'automount', 'netdev', 'network', 'rdp', 'ovpn', 'gdbinit', 'tscn', 'tres', 'theme', 'bicep']],
  ['bash', ['csh', 'tcsh', 'ash', 'dash', 'bats', 'ebuild', 'eclass', 'pkgbuild', 'apkbuild', 'xsh', 'nu']],
  ['python', ['smk', 'snakefile', 'sage', 'mojo', 'gd', 'vy']],
  ['cpp', ['inl', 'txx', 'cppm', 'ixx', 'metal', 'ispc', 'mq4', 'mq5', 'mqh']],
  ['rust', ['ron', 'move', 'cairo']],
  ['go', ['odin', 'templ']],
  ['haskell', ['purs', 'idr', 'agda', 'lean', 'dhall']],
  ['scheme', ['fnl', 'janet', 'kicad_mod', 'kicad_sym', 'kicad_wks']],
  ['clojure', ['bb']],
  ['perl', ['raku', 'rakumod', 'p6', 'pm6']],
  ['yaml', ['unity', 'prefab', 'meta', 'cff']],
  ['graphql', ['prisma']],
  // Genes, checksums, materials, colour tables and other lists kept as plain lines.
  ['plaintext', ['fasta', 'fa', 'fna', 'faa', 'ffn', 'frn', 'fastq', 'fq', 'sam', 'gff', 'gff3', 'gtf', 'bed', 'bedgraph', 'wig', 'nwk', 'newick', 'nexus', 'aln', 'sfv', 'md5', 'sha1', 'sha256', 'sha512', 'mtl', '3dl', 'pts', 'sat', 'x_t', 'bdf', 'hpgl', 'ldr', 'mpd']],
  ['ini', ['flatpakref', 'flatpakrepo']],
  ['xml', ['xmp', 'fcpxml', 'pzfx', 'svgfont', 'twb', 'tds', 'xmcd']],
  ['latex', ['lyx']],
  ['sql', ['plsql', 'pks', 'pkb', 'trg']],
  ['latex', ['tikz', 'pgf', 'rnw', 'snw', 'bst', 'aux', 'bbl']],
  ['markdown', ['mdc', 'markdn', 'mdtxt', 'mdtext', 'rmarkdown']],
  ['reasonml', ['res', 'resi']],
  ['properties', ['po', 'strings', 'ftl']],
  ['plaintext', ['rst', 'org', 'textile', 'wiki', 'mediawiki', 'creole', 'fountain', 'bbcode', 'roff', 'troff', 'man', 'puml', 'plantuml', 'iuml', 'd2', 'gnuplot', 'plt', 'cob', 'cbl', 'cobol', 'cpy', 'jcl', 'rpg', 'abap', 'ledger', 'beancount', 'journal', 'taskpaper', 'pug', 'jade', 'slim', 'mailmap', 'codeowners', 'srec', 's19', 'hex', 'ihx', 'lss', 'ld', 'lds', 'cir', 'sp', 'spice', 'ckt', 'net', 'asy', 'cue', 'csl']],
]
for (const [language, endings] of MORE) BY_LANGUAGE[language] = [...(BY_LANGUAGE[language] ?? []), ...endings]
// Whole names of files that have no ending of their own.
const BY_NAME: Record<string, string> = {
  makefile: 'makefile', gnumakefile: 'makefile', dockerfile: 'dockerfile', containerfile: 'dockerfile', gemfile: 'ruby', rakefile: 'ruby', podfile: 'ruby',
  vagrantfile: 'ruby', brewfile: 'ruby', procfile: 'bash', jenkinsfile: 'groovy', pipfile: 'toml', justfile: 'makefile', caddyfile: 'nginx',
  '.bashrc': 'bash', '.zshrc': 'bash', '.profile': 'bash', '.bash_profile': 'bash', '.env': 'properties', '.gitignore': 'plaintext', '.gitconfig': 'ini',
  '.editorconfig': 'ini', '.npmrc': 'ini', '.vimrc': 'vim', '.htaccess': 'apache', 'cmakelists.txt': 'cmake', readme: 'plaintext', license: 'plaintext', copying: 'plaintext',
}
// highlight.js ships some languages under another name, or not at all (they are coloured as their nearest kin).
const NEAREST: Record<string, string> = { toml: 'ini', hcl: 'ini', solidity: 'javascript', zig: 'rust', 'objectivec-h': 'objectivec' }

export const LANGUAGE_OF: Record<string, string> = {}
for (const [language, endings] of Object.entries(BY_LANGUAGE)) for (const ending of endings) if (!ending.includes('.') && !(ending in LANGUAGE_OF)) LANGUAGE_OF[ending] = language
/** The language a file is written in, or null if it is not a kind of text Sidepage knows. */
export function languageOf(name: string): string | null {
  const lower = name.replace(/^.*[\\/]/, '').toLowerCase()
  if (BY_NAME[lower]) return BY_NAME[lower]
  const dot = lower.lastIndexOf('.')
  const ending = dot >= 0 ? lower.slice(dot + 1) : ''
  return LANGUAGE_OF[ending] ?? null
}
/** highlight.js's own name for a language (the one its rules are fetched under). */
export const rulesFor = (language: string) => NEAREST[language] ?? language
