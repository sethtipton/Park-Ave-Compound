const paths:Record<string,string>={
 School:'M9 5V3h6v2M5 20V9a7 5 0 0 1 14 0v11a1 1 0 0 1-1 1H6Z M8 20v-6h8v6M10 9h4M5 11H3v7h2M19 11h2v7h-2',
 Gymnastics:'M3 21h18M12 20l-2-8L4 6m6 6 9-7M3 13l7-1 7 4M9 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 Sports:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 7l5 4-2 5H9l-2-5zM12 7V3M7 11l-4-1m14 1 4-1M9 16l-3 3m9-3 3 3',
 Work:'M3 7h18v13H3zM8 7V4h8v3M3 11q9 5 18 0M12 12v3',
 Call:'M4 3h4l2 5-3 2q2 5 7 7l2-3 5 2v4q-1 2-5 1Q3 17 3 5Z',
 Appointment:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
 Birthday:'M4 21V11h16v10zM4 15q2 3 4 0t4 0 4 0 4 0M8 11V7m4 4V7m4 4V7M8 4v-1m4 1V3m4 1V3',
 Meal:'M4 3v6q3 4 6 0V3M7 3v18M18 21V3q-5 4-4 10h4',
 Pickup:'M3 17V11l3-6h12l3 6v6zM3 11h18M6 14h1m10 0h1M5 17v3m14-3v3',
 Travel:'M2 12l8-3V4q2-4 4 0v5l8 3v2l-8-1v5l3 2v1l-5-1-5 1v-1l3-2v-5l-8 1Z',
 Party:'M3 21 8 6q8 3 10 10ZM6 12l6 6M14 6l2-4m2 7 3-3m-1 7h2M10 2h.1',
 Library:'M12 7Q8 3 2 5v14q6-2 10 2 4-4 10-2V5Q16 3 12 7v14',
 Music:'M8 17V6l12-3v12M8 17a3 3 0 1 1-3-3h3M20 15a3 3 0 1 1-3-3h3',
 Home:'M2 12 12 3l10 9M5 10v11h5v-7h4v7h5V10',
 Event:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h.1m4 0h.1m4 0h.1',
 Notice:'M3 9h5l12-5v16L8 15H3zM8 9v6l2 6H6l-2-6',
 Morning:'M3 17h18M6 17a6 6 0 0 1 12 0M12 4v3M4 8l2 2m14-2-2 2M6 21h12',
 Clothes:'M8 4q4 5 8 0l6 4-3 5-3-2v10H8V11l-3 2-3-5Z',
 Teeth:'M4 18h10l3-7V4h4v10l-4 7H4Q1 20 4 18ZM17 5h-5m5 3h-5m5 3h-5',
 Coat:'M9 3h6l2 3 5 10-4 2-2-5v8H8v-8l-2 5-4-2L7 6ZM9 3l3 6 3-6m-3 6v12',
 Rain:'M2 12a10 9 0 0 1 20 0Q17 9 12 12Q7 9 2 12ZM12 12v7q0 4-4 1M12 2v2',
 Shoes:'M3 7h5q3 6 12 7 2 0 2 5H3ZM3 16h18M11 10l-2 2m6 0-2 2',
 Done:'M4 12l5 5L20 6'
}
export function Picture({kind}:{kind:string}){
 return <svg className="picture" aria-hidden viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={paths[kind]??paths.Event}/></svg>
}
// The four animal portraits follow the existing profile palette.
export function Buddy({index}:{index:number}){
 const ears=['M3 14 2 3l8 5h8l8-5-1 11','M5 15a5 5 0 1 1 6-7h6a5 5 0 1 1 6 7','M8 13Q1 0 8 1q4 0 5 9h2q1-9 5-9 7-1 0 12','M4 15V4l7 5h6l7-5v11']
 return <svg className="buddy" viewBox="0 0 28 28" aria-hidden fill="currentColor">
  <path d={ears[index%4]}/><ellipse cx="14" cy="17" rx="11" ry="9.5"/>
  <g fill="var(--park-on-accent)"><circle cx="10" cy="16" r="1.55"/><circle cx="18" cy="16" r="1.55"/>
    <path d="M12 19q2-1.5 4 0l-2 2Z"/></g>
  {index===3&&<path d="M1 18h6M2 22l5-2m20-2h-6m5 4-5-2" stroke="currentColor" strokeWidth="1.8"/>}
 </svg>
}
