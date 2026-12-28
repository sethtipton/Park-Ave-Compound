export const headings={
  morning:'Morning guidance',afternoon:'Afternoon guidance',evening:'Evening guidance',
  helpful:'Helpful suggestions',skip:'Skip suggestions',skipQuotes:'Skip quotes',
  bio:'About me',interests:'Interests',goals:'Current goals',routines:'Routines',
  preferences:'Preferences',tone:'How to talk to me',inspiration:'Inspiration',
  lead:'Preparation minutes',activities:'Favorite activities',responsibilities:'Recurring responsibilities',
  avoid:'Reminders to avoid',themes:'Quote themes',advance:'Prepare the day before',
  quotes:'Favorite quotes',instructions:'Custom instructions'
}

export function parse(text){
  const fields={}
  const sections=text.replaceAll('\r\n','\n').split(/^##[ \t]+/m).slice(1)
  for(const section of sections){
    const [title,...lines]=section.split('\n')
    const key=Object.keys(headings).find(k=>headings[k].toLowerCase()===title.trim().toLowerCase())
    if(!key)continue
    const value=lines.join('\n').trim().slice(0,400)
    if(key==='lead'){
      if(/^\d{1,3}$/.test(value)&&Number(value)<=180)fields.lead=Number(value)
    }else if(['themes','advance','skip','skipQuotes','helpful'].includes(key)){
      const items=value.toLowerCase().split(/[,\n]/).map(s=>s.trim()).filter(Boolean).slice(0,12)
      if(items.length)fields[key]=items
    }else fields[key]=value
  }
  return fields
}
