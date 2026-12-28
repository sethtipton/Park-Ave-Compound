import {sunAt,type Solar} from './sun.ts'

export function parkScheme(lighting:string,night:boolean|undefined,solar:Solar|undefined,now:Date){
  if(lighting==='Auto'){
    const dark=night??(solar?sunAt(now,solar).elevation<-.833:false)
    return dark?'dark':'light'
  }
  return lighting==='Night'||lighting==='Dusk'?'dark':'light'
}
