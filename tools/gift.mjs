import {copyFileSync,cpSync,mkdirSync,writeFileSync,existsSync,mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
const name='Ferguson Display'
const base=mkdtempSync(join(tmpdir(),'ferguson-'))
const dest=join(base,name)
if(!existsSync('dist/ferguson/ferguson.glb'))throw Error('Export Ferguson first')
mkdirSync(dest)
cpSync('dist/ferguson',join(dest,'display'),{recursive:true})
for(const file of ['start.mjs','readings.mjs','feed.mjs'])copyFileSync('tools/'+file,join(dest,file))
copyFileSync('FERGUSON.md',join(dest,'Start here.txt'))
writeFileSync(join(dest,'Open Ferguson.command'),`#!/bin/zsh
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then source "$HOME/.nvm/nvm.sh"; fi
node start.mjs --open
`,{mode:0o755})
writeFileSync(join(dest,'Open Ferguson.cmd'),'@echo off\r\ncd /d "%~dp0"\r\nnode start.mjs --open\r\nif errorlevel 1 pause\r\n')
const archive=join(process.cwd(),'dist',name+'.zip')
execFileSync('/usr/bin/ditto',['-c','-k','--norsrc','--keepParent',dest,archive])
console.log(archive)
