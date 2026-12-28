import {answer} from './answer.mjs'
let input=''
for await(const chunk of process.stdin){input+=chunk;if(input.length>64000)process.exit(1)}
try{process.stdout.write(JSON.stringify(await answer(JSON.parse(input))))}
catch{process.stdout.write(JSON.stringify({text:'I couldn’t complete that local lookup.',source:'Nexus Chat',limit:'Check the local model or data source and retry.'}))}
