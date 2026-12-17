import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path/posix'
import MarkdownIt from 'markdown-it'

const repo = 'https://github.com/memran/marwa-framework'
const git = (...args) => execFileSync('git', args, { cwd: '..', encoding: 'utf8' }).trim()
const versions = new Map()
for (const tag of git('tag', '--sort=-version:refname').split('\n')) {
  const line = tag.match(/^v(\d+\.\d+)\.\d+$/)?.[1]
  if (line && !versions.has(line)) versions.set(line, tag)
  if (versions.size === 2) break
}
if (!versions.size) throw Error('Fetch release tags before building')
const [stable] = versions.keys()
versions.set('dev', 'main')
const groups = {
  'Prologue': 'CHANGELOG VISION',
  'Getting Started': 'getting-started/installation getting-started/configuration getting-started/project-structure getting-started/starter-kits tutorials/quick-start getting-started/complete-tutorial recipes/deployment',
  'Architecture Concepts': 'architecture/boot-flow architecture/service-container architecture/service-providers api/facades tutorials/modules tutorials/http-kernel architecture/design',
  'The Basics': 'basics/routing basics/middleware basics/csrf-protection tutorials/controllers basics/requests basics/responses tutorials/view tutorials/theme basics/url-generation basics/session tutorials/validation tutorials/error-pages basics/logging',
  'Digging Deeper': 'console/index tutorials/caching tutorials/events tutorials/storage api/helpers tutorials/http-client tutorials/mail tutorials/notifications tutorials/queue tutorials/scheduling tutorials/image tutorials/rest-api',
  'Security': 'security/authentication security/authorization tutorials/security security/security-best-practices',
  'Database': 'tutorials/database tutorials/seeding',
  'Marwa ORM': 'tutorials/models api/models',
  'Testing': 'recipes/testing tutorials/debugbar recipes/troubleshooting',
  'Developer Tools': 'developer/ai-coding developer/console tutorials/console',
}
const labels = {
  CHANGELOG:'Release Notes', VISION:'Vision', 'architecture/boot-flow':'Request Lifecycle',
  'console/index':'Marwa Console', 'tutorials/queue':'Queues', 'tutorials/storage':'File Storage',
  'tutorials/scheduling':'Task Scheduling', 'tutorials/view':'Views', 'tutorials/error-pages':'Error Handling',
  'tutorials/console':'Console Tutorial', 'developer/console':'Command Development',
  'api/models':'Model Reference', 'basics/url-generation':'URL Generation', 'tutorials/http-client':'HTTP Client',
  'tutorials/rest-api':'REST API', 'developer/ai-coding':'AI Coding', 'tutorials/http-kernel':'HTTP Kernel',
  'tutorials/security':'Security Tutorial', 'getting-started/http-entry-point':'HTTP Entry Point',
  'getting-started/index':'Getting Started', 'recipes/index':'Recipes', 'reference/index':'Reference Index',
  'api/http':'HTTP', 'api/http-client':'HTTP Client', architecture:'Architecture Overview'
}
const title = key => labels[key] || key.split('/').pop().replaceAll('-', ' ').replace(/\b\w/g, c=>c.toUpperCase())
const file = key => key === 'README' ? 'index.html' : key.replaceAll('/', '-')+'.html'
const md = new MarkdownIt()
const escape = md.utils.escapeHtml
function page(name, root, body, version = stable) {
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="${root}modules.svg"><title>${escape(name)} · Marwa Framework</title><link rel="stylesheet" href="${root}style.css">
<header><nav><a class="brand" href="${root}index.html"><svg width="36" height="32" viewBox="0 0 36 32" aria-hidden="true"><path fill="#ed5037" d="M0 28V4h7l11 12L29 4h7v24h-8V15L18 27 8 15v13Z"/></svg>Marwa</a>
<a href="${root}docs/${version}/index.html">Docs</a><a href="${repo}">GitHub ↗</a></nav></header>
${body}</html>`
}
mkdirSync('dist/docs', {recursive:true})
writeFileSync('dist/docs/index.html', `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Marwa documentation</title>
<meta http-equiv="refresh" content="0;url=${stable}/index.html">
<a href="${stable}/index.html">Read the latest Marwa documentation</a></html>`)
copyFileSync('node_modules/mermaid/dist/mermaid.min.js','dist/mermaid.min.js')
for (const asset of ['style.css','modules.svg']) copyFileSync(asset,'dist/'+asset)
const home = readFileSync('home.html','utf8').replaceAll('@version',stable).replaceAll('@tag',versions.get(stable))
writeFileSync('dist/index.html',page('Modular PHP', '', home))

const editions = new Map()
for (const [version, ref] of versions) {
  const dev = version === 'dev'
  const paths = dev ? readdirSync('../docs',{recursive:true}) : git('ls-tree','-r','--name-only',ref+':docs').split('\n')
  const keys = paths.filter(p=>p.endsWith('.md')).map(p=>p.slice(0,-3)).sort()
  editions.set(version, keys)
}
for (const [version, keys] of editions) {
  const ref = versions.get(version)
  const dev = version === 'dev'
  const sections = Object.entries(groups).map(([name,list])=>[name,list.split(' ').filter(k=>keys.includes(k))])
  const rest = keys.filter(k=>k!=='README' && !sections.some(([,items])=>items.includes(k)))
  sections.push(['API Reference',rest.filter(k=>k.startsWith('api/'))],['More Guides',rest.filter(k=>!k.startsWith('api/'))])
  const out = 'dist/docs/'+version+'/'
  mkdirSync(out,{recursive:true})
  for (const key of keys) {
    const links = sections.filter(([,items])=>items.length).map(([name,items])=>
      `<section><h3>${name}</h3>${items.map(k=>`<a ${key===k?'aria-current="page"':''} href="${file(k)}">${title(k)}</a>`).join('')}</section>`).join('')
    const options = [...versions].map(([v,t])=>`<option value="../${v}/${editions.get(v).includes(key) ? file(key) : 'index.html'}" ${v===version?'selected':''}>${v==='dev'?'Development':v+'.x · '+t}</option>`).join('')
    const sidebar = `<aside><select aria-label="Documentation version" onchange="location.href=this.value">${options}</select>
<details open><summary>Browse topics</summary><input type="search" placeholder="Filter topics" aria-label="Filter topics">
<a href="index.html">Documentation</a>${links}</details></aside>`
    const headings = []
    md.renderer.rules.heading_open = (tokens,i,opts,env,self)=>{
      const name = tokens[i+1].content.replace(/[`*]/g,'')
      const base = name.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu,'').replaceAll(' ','-')
      let id = base
      for(let n=1; headings.some(h=>h.id===id); n++) id=base+'-'+n
      headings.push({id,name,level:tokens[i].tag})
      tokens[i].attrSet('id',id)
      return self.renderToken(tokens,i,opts)
    }
    md.renderer.rules.link_open = (tokens,i,opts,env,self)=>{
      const token = tokens[i]
      let [href,fragment] = token.attrGet('href').split('#')
      if (href && !/^(?:\w+:|\/\/)/.test(href)) {
        const path = join(dirname(key),href).replace(/\.md$/,'')
        const aliases = {
          'tutorials/views':'tutorials/view', 'basics/views':'tutorials/view',
          'tutorials/uploads':'tutorials/storage', 'console/commands':'console/index',
          'developer/contributing':'../CONTRIBUTING.MD'
        }
        const resolved = aliases[path] || path
        const target = keys.includes(resolved) ? resolved : keys.find(k=>k.endsWith('/'+resolved.split('/').pop()))
        if (!target && resolved !== '../CONTRIBUTING.MD' && href.endsWith('.md')) throw Error(key+' links to '+href)
        if (target==='recipes/troubleshooting' && ['database','session','email'].includes(fragment)) fragment+='-issues'
        token.attrSet('href',(target ? file(target) : repo+'/blob/'+ref+'/'+join('docs',resolved))+(fragment?'#'+fragment:''))
      }
      return self.renderToken(tokens,i,opts)
    }
    const source = key+'.md'
    const content = key==='README' ? `<h1>Documentation</h1><p>Marwa Framework · ${ref}</p><div class="index">${links}</div>` :
      md.render(dev ? readFileSync('../docs/'+source,'utf8') : git('show',ref+':docs/'+source))
    const toc = headings.filter(h=>h.level==='h2').map(h=>`<a href="#${h.id}">${escape(h.name)}</a>`).join('')
    const diagrams = content.includes('class="language-mermaid"') ? `
<script src="../../mermaid.min.js"></script>
<script type="module">
mermaid.initialize({startOnLoad:false, securityLevel:'strict', theme:'neutral'})
let diagramId = 0
for (const code of document.querySelectorAll('pre > code.language-mermaid')) {
  try {
    const {svg} = await mermaid.render('diagram-' + diagramId++, code.textContent.replace(/^flowchart LR/, 'flowchart TD'))
    const figure = document.createElement('figure')
    figure.className = 'diagram'
    figure.innerHTML = svg
    const chart = figure.querySelector('svg')
    chart.style.width = chart.viewBox.baseVal.width + 'px'
    code.parentElement.replaceWith(figure)
  } catch (error) {
    // Leave the original source readable if a historical diagram cannot render.
    console.error(error)
  }
}
</script>` : ''
    const body = `<main class="docs">${sidebar}<article>${content}</article>${diagrams}<div class="toc">${toc?'<h3>On this page</h3>'+toc:''}<a href="${repo}/blob/${ref}/docs/${source}">View source ↗</a></div></main>
<script>
const menu=document.querySelector('details')
if(matchMedia('(max-width: 800px)').matches) menu.open=false
else {
  const active=menu.querySelector('[aria-current]')
  if(active) menu.scrollTop=Math.max(0,active.offsetTop-320)
}
document.querySelector('input').oninput=e=>{
  for(const group of menu.querySelectorAll('section')){
    for(const a of group.querySelectorAll('a')) a.hidden=!a.textContent.toLowerCase().includes(e.target.value.toLowerCase())
    group.hidden=!group.querySelector('a:not([hidden])')
  }
}
</script>`
    writeFileSync(out+file(key),page((key==='README'?'Documentation':title(key))+' · '+ref,'../../',body,version))
  }
}

// Check project-relative links, version selectors and heading anchors before publishing.
const pages = new Map()
for (const path of readdirSync('dist',{recursive:true}).filter(p=>p.endsWith('.html'))) {
  pages.set(path,readFileSync('dist/'+path,'utf8'))
}
for (const [path,html] of pages) {
  for (const [,url] of html.matchAll(/(?:href|src|value)="([^"]*)"/g)) {
    if (/^\w+:/.test(url)) continue
    const [relative,anchor] = url.split('#')
    const dest = relative ? join(dirname(path),relative) : path
    if (['style.css','modules.svg','mermaid.min.js'].includes(dest)) continue
    if (!pages.has(dest) || (anchor && !pages.get(dest).includes(`id="${anchor}"`))) {
      throw Error(`Broken link in ${path}: ${url}`)
    }
  }
}
console.log(`Checked ${pages.size} pages`)
